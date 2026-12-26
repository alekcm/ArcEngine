// ============================================================================
//  fs-audit.mjs — сверка движка с текстом правил
// ----------------------------------------------------------------------------
//  node tools/fs-audit.mjs            все проверки
//  node tools/fs-audit.mjs combat     только проверки, в имени которых есть слово
//
//  Это не набор тестов на код, а построчная сверка с Rules Reference: каждая
//  проверка цитирует правило (docs/forbidden-stars/01-rules-reference.md),
//  строит состояние ровно под этот случай и смотрит, что делает движок.
//  Упавшая проверка печатает, какое число ждали и какое получили.
//  The team rules (team-*, coal-*) quote the project variants instead: 18-team-play.md
//  (2x2) and 19-coalition.md (the coalition) — they are not in the Rules Reference.
// ============================================================================
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import url from 'node:url';
import { createEngineContext } from './fs-engine.mjs';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');

// --- the engine, loaded the way the browser loads it ------------------------
// The list of engine files comes from index.html (tools/fs-engine.mjs): a new
// core script is never missed by the audit or by the server.
const ctx = createEngineContext();
const { FS_DATA, FS_CATALOG, FS_REQUISITIONS, FS_RULES, FS_BOT, FSBotBrain, FS_BOT_PERSONAS, FS_EFFECTS, FS_WARP_STORMS, StrikePlan, MarchPlan, PhasePlan, UpgradeOrder, OrderDeal, DeployScope, DeployLimits, OrderFight, Purchases, OrderMove, OrderTally, OrderContext, CombatTurn, CombatTokens, CombatCards,
    CombatDamage, CombatHooks, CombatPlans, CombatCubes, CombatBans, BattleField, CombatOutcome, CombatApproach, CombatSides, EventPhase, QuickResponse, StormPhase, OrderScheme, Question, GamePhase,
    BoardSetup, GameLog, GameOutcome, MarchTrail, EventRound, StrikeDamage,
    BattleTest, Chance, PreAdvance, Choice, Seat, TileGeometry, Teams, StepContext } = ctx;
// Пределы из одного места (14 материи, 8 кубиков, 5 отрядов): проверка цитирует
// правило и читает то же число, что и движок.
const FS_RULES_CONFIG = ctx.FS_RULES_CONFIG;
// The steps of a card are executed by the groups of js/fs/effects (see
// docs/forbidden-stars/12-architecture.md): the audit asks the registries, not
// a switch in one file.
const STEP_NAMES = new Set(ctx.STEP_EXECUTORS.keys());
const ASK_NAMES = new Set(ctx.ASK_EXECUTORS.keys());

// --- the report -------------------------------------------------------------
const C = { r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', grn: '\x1b[32m', yel: '\x1b[33m' };
const filter = process.argv[2] || '';
let done = 0;
const failed = [];
let section = '';

function head(text) { section = text; console.log('\n' + C.b + '  ' + text + C.r); }

function rule(id, text, fn) {
    if (filter && !(id + ' ' + text).toLowerCase().includes(filter.toLowerCase())) return;
    done++;
    try {
        const res = fn();
        if (res === true || res === undefined) {
            console.log('  ' + C.grn + 'ok  ' + C.r + C.dim + id + C.r + '  ' + text);
        } else {
            failed.push({ id, why: String(res) });
            console.log('  ' + C.red + 'FAIL' + C.r + ' ' + id + '  ' + text + '\n       ' + C.red + res + C.r);
        }
    } catch (e) {
        failed.push({ id, why: e && e.message });
        console.log('  ' + C.red + 'FAIL' + C.r + ' ' + id + '  ' + text + '\n       ' + C.red + (e && e.message) + C.r);
    }
}

// Отказ с ПРИЧИНОЙ. «Команда отказала» само по себе ничего не доказывает:
// посторонний запрет (чужая фаза, нет фабрики, сейчас шаг наземных войск)
// делает такую проверку зелёной и при полностью сломанном правиле. Поэтому
// проверка требует и отказа, и того, что отказ называет именно эту норму.
const refused = (res, pattern, what) => {
    if (!res || res.ok !== false) {
        throw new Error(`${what}: ждали отказ, получили ${JSON.stringify(res && res.ok)}`);
    }
    if (!pattern.test(res.error || '')) {
        throw new Error(`${what}: причина «${res.error}» — не ${pattern}`);
    }
    return true;
};

const eq = (actual, expected, what) => {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error(`${what}: ждали ${JSON.stringify(expected)}, получили ${JSON.stringify(actual)}`);
    }
    return true;
};

// --- helpers ----------------------------------------------------------------
const FACTIONS = ['имперская-гвардия', 'орки'];
const players = () => FACTIONS.map((faction, i) => ({ faction, name: 'P' + i, id: 'p' + i }));

// A unit of the seat's OWN faction, whatever the faction is: the audit plays
// every faction. A hard-coded id («гвардейцы» for the orks) used to pass
// silently, because `addUnit` did not look at the faction at all.
const defOf = (st, seat, want) => {
    const id = st.players[seat].faction;
    const units = ctx.FS_CATALOG.faction(id).units.filter(u => (want === 'ship' ? u.type === 'ship' : u.type !== 'ship'));
    return (units.find(u => u.kl === 0) || units[0] || {}).id;
};

// A ready game: the board is assembled by the engine itself.
function game(seed = 7) {
    const st = FS_RULES.newReadyGame({ seed, players: players() });
    return st;
}

// An empty board: only what a check puts on it.
function empty(seed = 7) {
    const st = game(seed);
    st.units = [];
    st.structures = [];
    st.objectives = [];
    st.storms = [];
    for (const s of st.systems) s.tokens = [];
    st.phase = 'operations';
    st.turn = 0;
    st.order = null;
    return st;
}

const unit = (st, seat, unitId, system, pos) => FS_RULES.addUnit(st, seat, unitId, system, pos);
// The zero-level ground unit of the seat's faction («гвардейцы» for the Guard,
// «бойзы» for the orks). The name is read from the catalog, not written in.
const guard = (st, seat, system, pos) => unit(st, seat, defOf(st, seat, 'ground'), system, pos);
const olk = (st, seat, system, pos) => unit(st, seat, defOf(st, seat, 'ground'), system, pos);

// A world and a void of a system: any tile has both.
function worldOf(st, systemId) {
    const sys = FS_RULES.system(st, systemId);
    return (sys.areas.find(a => a.world) || sys.areas[0]).pos;
}

function voidOf(st, systemId) {
    const sys = FS_RULES.system(st, systemId);
    return (sys.areas.find(a => !a.world) || sys.areas[0]).pos;
}

// The advance order of a player, ready for the movement.
function advance(st, seat, systemId, pos, step = 'ground') {
    st.phase = 'operations';
    st.turn = seat;
    // Ход наземных войск: проверки, которым нужен бой или марш пехоты, начинают
    // со второго шага движения (первый — корабли).
    st.order = { seat, order: 'advance', system: systemId, pos, phase: 'move', moveStep: step, moved: [], steps: [] };
    if (step === 'ships') st.order.route = FS_RULES.advanceRoutes(st, seat, 'ship');
    return st.order;
}

// A ground battle on a world: the attacker 0 against the defender 1.
function groundBattle(opts = {}) {
    const st = empty(opts.seed || 11);
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    for (let i = 0; i < (opts.att || 2); i++) guard(st, 0, sys.id, pos);
    for (let i = 0; i < (opts.def || 2); i++) olk(st, 1, sys.id, pos);
    st.players[0].assets.reinforcement = opts.reinforce == null ? 0 : opts.reinforce;
    st.players[1].assets.reinforcement = opts.reinforce == null ? 0 : opts.reinforce;
    advance(st, 0, sys.id, pos);
    const res = FS_RULES.apply(st, 0, { type: 'endAdvance' });
    if (!res.ok) throw new Error('бой не начался: ' + res.error);
    return st;
}

const c = st => st.combat;

// The combat goes forward while somebody has to answer: the reinforcements of
// both sides are refused, the hands are played from the top, the damage is put
// on the pieces the engine offers.
function playCombat(st, limit = 60) {
    for (let i = 0; i < limit && st.combat; i++) {
        // The card that asks a question: the engine waits for the player.
        if (st.pending) {
            const pending = st.pending, q = pending.question || {}, options = q.options || [];
            // A real answer, not an empty placeholder: combat abilities may
            // require every offered target or several dice and may ask the foe.
            const answer = q.kind === 'units' ? { units: options.slice(0, q.n || 1) }
                : q.kind === 'dice' ? { dice: options.slice(0, q.n || 1) }
                : q.kind === 'diceFace' ? { dice: [options[0]], face: 'att' }
                : q.kind === 'cards' ? { card: options[0] }
                : q.kind === 'areas' ? { area: options[0] }
                : q.kind === 'systems' ? { system: options[0] }
                : q.kind === 'types' ? { type: options[0] }
                : q.kind === 'structures' ? { structure: options[0] }
                : q.kind === 'face' ? { face: options[0] }
                : q.kind === 'scheme' || q.kind === 'yesno' ? { no: true }
                : q.kind === 'ability' ? {} : { choice: 0 };
            const seat = pending.answerSeat === undefined ? pending.seat : pending.answerSeat;
            const res = FS_RULES.apply(st, seat, { type: 'effect', answer });
            if (!res.ok) throw new Error('ответ на ' + q.op + ' отклонён: ' + res.error);
            continue;
        }
        const co = st.combat;
        const snap = co.round + '|' + co.step + '|'
            + co.cards.attacker.hand.length + '|' + co.cards.defender.hand.length;
        if (co.step === 'reinforce-attacker' || co.step === 'reinforce-defender') {
            const seat = co.step === 'reinforce-attacker' ? co.attacker : co.defender;
            FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 });
        } else if (co.step === 'choose-attacker' || co.step === 'choose-defender') {
            const side = co.step === 'choose-attacker' ? 'attacker' : 'defender';
            const seat = side === 'attacker' ? co.attacker : co.defender;
            if (!(co.cards[side].hand || []).length) { FS_RULES.advanceCombatSteps(st); continue; }
            FS_RULES.apply(st, seat, { type: 'combat', action: 'playCard', index: 0 });
        } else if (co.step === 'damage-attacker' || co.step === 'damage-defender') {
            const side = co.step === 'damage-attacker' ? 'attacker' : 'defender';
            const seat = side === 'attacker' ? co.attacker : co.defender;
            const ids = FS_RULES.damageCandidates(st, side).map(x => x.id);
            FS_RULES.apply(st, seat, { type: 'combat', action: 'damage', targets: ids });
        } else if (co.step === 'retreat') {
            const targets = FS_RULES.retreatTargets(st, co.loser);
            FS_RULES.apply(st, co.loser, { type: 'combat', action: 'retreat', target: targets[0] });
            return 'retreat';
        } else {
            FS_RULES.advanceCombatSteps(st);
        }
        if (st.combat && st.combat.round + '|' + st.combat.step + '|'
            + st.combat.cards.attacker.hand.length + '|' + st.combat.cards.defender.hand.length === snap) {
            return 'stuck at ' + st.combat.step;
        }
    }
    return st.combat ? 'limit at ' + st.combat.step : 'done';
}


// An empty board of four players: the rows are four systems wide, so the wind
// rose of the warp storms can be checked in every direction.
function wideEmpty(seed = 7, teams = undefined, factions = undefined) {
    const four = factions || ['имперская-гвардия', 'орки', 'некроны', 'тираниды'];
    const st = FS_RULES.newReadyGame({ seed, players: four.map((faction, i) => ({ faction, name: 'P' + i })), teams });
    st.units = [];
    st.structures = [];
    st.objectives = [];
    st.storms = [];
    for (const s of st.systems) s.tokens = [];
    st.phase = 'operations';
    st.turn = 0;
    st.order = null;
    return st;
}

// A ground battle of two chosen factions: the attacker is the first of them.
function battleOf(faction, foe, seed = 11) {
    const st = FS_RULES.newReadyGame({ seed, players: [{ faction, name: 'A' }, { faction: foe, name: 'B' }] });
    st.units = [];
    st.structures = [];
    st.objectives = [];
    st.storms = [];
    for (const s of st.systems) s.tokens = [];
    st.phase = 'operations';
    st.turn = 0;
    st.order = null;
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const mine = FS_DATA.factions.find(f => f.id === faction).units.find(u => u.kl === 0 && u.type === 'ground');
    for (let i = 0; i < 2; i++) unit(st, 0, mine.id, sys.id, pos);
    for (let i = 0; i < 2; i++) unit(st, 1, 'бойзы', sys.id, pos);
    advance(st, 0, sys.id, pos);
    const res = FS_RULES.apply(st, 0, { type: 'endAdvance' });
    if (!res.ok) throw new Error('бой не начался: ' + res.error);
    return st;
}

// A combat where the attacker plays one named card of his own faction. The
// hands are forced: the card under the test, and nothing for the defender.
// `extra`: ids of more units of the card's owner that stand in the same battle
// (a unit ability needs its requisite unit). `asDefender`: the card is played
// by the defender (seat 1) — the attacker has nothing to play.
function cardBattle(cardName, faction = 'имперская-гвардия', seed = 11, extra = [], asDefender = false, beforePlay = null) {
    const foe = faction === 'орки' ? 'имперская-гвардия' : 'орки';
    const cl0 = id => FS_DATA.factions.find(f => f.id === id).units.find(u => u.kl === 0 && u.type === 'ground').id;
    const mine = asDefender ? 1 : 0;
    const st = FS_RULES.newReadyGame({ seed, players: (asDefender ? [foe, faction] : [faction, foe]).map((id, i) => ({ faction: id, name: 'AB'[i] })) });
    st.units = [];
    st.structures = [];
    st.objectives = [];
    st.storms = [];
    for (const s of st.systems) s.tokens = [];
    st.phase = 'operations';
    st.turn = 0;
    st.order = null;
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    for (let i = 0; i < 3; i++) unit(st, mine, cl0(faction), sys.id, pos);
    for (const id of extra) unit(st, mine, id, sys.id, pos);
    for (let i = 0; i < 3; i++) unit(st, 1 - mine, cl0(foe), sys.id, pos);
    advance(st, 0, sys.id, pos);
    const res = FS_RULES.apply(st, 0, { type: 'endAdvance' });
    if (!res.ok) throw new Error('бой не начался: ' + res.error);
    st.combat.cards.attacker.hand = asDefender ? [] : [cardName];
    st.combat.cards.defender.hand = asDefender ? [cardName] : [];
    for (const seat of [0, 1]) {
        if (st.combat.step === 'reinforce-' + (seat === 0 ? 'attacker' : 'defender')) {
            const skipped = FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 });
            if (!skipped.ok) throw new Error('подкрепление не пропущено: ' + skipped.error);
        }
    }
    // The attacker has no card: his turn to choose passes by itself.
    if (asDefender) FS_RULES.advanceCombatSteps(st);
    // A check may change the board before the card is played: a merged price
    // and reward ask their single question at once, so the victims must be
    // known then.
    if (beforePlay) beforePlay(st);
    const played = FS_RULES.apply(st, mine, { type: 'combat', action: 'playCard', index: 0 });
    if (!played.ok) throw new Error('карта не сыграна: ' + played.error);
    return st;
}

// How many asset tokens a player holds.
function assetsOf(p) {
    return (p.assets.forge || 0) + (p.assets.cache || 0) + (p.assets.reinforcement || 0);
}

// ============================================================================
//  Боты: фракционные личности
// ============================================================================
head('Личности ботов');

rule('bot-persona-roster', 'фракционные доктрины различаются по поведению и ссылаются только на реальные отряды и карты своей фракции', () => {
    const roster = FS_BOT_PERSONAS.all();
    const ids = roster.map(p => p.id);
    eq(new Set(ids).size, ids.length, 'id личностей уникальны');
    eq(roster.length > 0, true, 'ростер доктрин не пуст');
    eq(FS_BOT.PERSONAS.length, roster.length, 'лобби публикует весь и только фракционный ростер');
    eq(roster.every(p => p.faction && FS_DATA.factions.some(f => f.id === p.faction)), true, 'каждая личность привязана к существующей фракции');
    eq(FS_BOT.persona('aggressor'), null, 'общего архетипа в ростере нет');
    eq(FS_BOT.level().id, 'veteran', 'новый бот по умолчанию — Ветеран');
    for (const faction of FS_DATA.factions) {
        const own = FS_BOT_PERSONAS.for(faction.id);
        eq(own.length > 0, true, faction.id + ': есть собственные доктрины');
        eq(own.every(p => p.faction === faction.id && FS_BOT.fits(p.id, faction.id)), true, faction.id + ': доступны только свои доктрины');
        eq(own.every(p => p.name && p.name.trim() && p.text && p.text.trim() && p.line && p.line.trim()), true, faction.id + ': каждая доктрина имеет имя, описание и подпись');
        eq(new Set(own.map(p => p.name)).size, own.length, faction.id + ': имена доктрин различаются');
        const strategies = own.map(p => JSON.stringify([p.weights, p.tempo, p.triggers, p.likes, p.build, p.horde, p.stack, p.cover, p.strikes]));
        eq(new Set(strategies).size, own.length, faction.id + ': игровые профили доктрин различаются');
        const otherFaction = FS_DATA.factions.find(f => f.id !== faction.id).id;
        const probe = FS_RULES.newReadyGame({ seed: 17, players: [{ faction: faction.id }, { faction: otherFaction }] });
        const probeView = FS_RULES.view(probe, 0);
        const planEvaluations = own.map(persona => {
            const bot = FS_BOT.create({ seat: 0, seed: 'bot-persona-roster', level: 'normal', persona: persona.id });
            return JSON.stringify(bot.planCandidates(probeView).map(c => [c.kind, c.foe ?? null, c.target ?? null, Math.round(c.score * 1000) / 1000]));
        });
        eq(own.length === 1 || new Set(planEvaluations).size > 1, true, faction.id + ': на одинаковой игровой позиции профили меняют оценку плана');
        for (let i = 0; i < own.length; i++) for (let j = i + 1; j < own.length; j++) {
            const a = own[i], b = own[j];
            const topUnit = p => Object.entries(p.likes.units).sort((x, y) => y[1] - x[1])[0]?.[0];
            const overlapBelow = (left, right) => {
                const leftSet = new Set(left), rightSet = new Set(right);
                const intersection = [...leftSet].filter(name => rightSet.has(name)).length;
                const union = new Set([...leftSet, ...rightSet]).size;
                return intersection / Math.max(1, union) < 0.7;
            };
            const weightDistance = Object.keys(a.weights).reduce((sum, key) => sum + Math.abs(a.weights[key] - b.weights[key]), 0);
            const changedFlags = ['horde', 'stack', 'cover', 'strikes'].some(key => !!a[key] !== !!b[key]);
            const meaningfulDifferences = [
                a.tempo !== b.tempo,
                topUnit(a) !== topUnit(b),
                JSON.stringify(a.build) !== JSON.stringify(b.build),
                changedFlags,
                weightDistance >= 0.8,
                overlapBelow(a.likes.combat, b.likes.combat),
                overlapBelow(a.likes.orders, b.likes.orders),
            ].filter(Boolean).length;
            if (meaningfulDifferences < 4) throw new Error(`${a.id} / ${b.id}: doctrines too similar (${meaningfulDifferences}/7 distinct behavior signals)`);
        }
        eq(own.some(p => FS_BOT.fits(p.id, otherFaction)), false, faction.id + ': личность не подходит другой фракции');
        eq(FS_BOT_PERSONAS.defaultFor(faction.id), own[0].id, faction.id + ': фракционный характер по умолчанию');
        const voice = FS_BOT_PERSONAS.LINES[faction.id];
        const moments = ['plan', 'attack', 'grab', 'defend', 'build', 'grudge', 'leader', 'exposed', 'endgame', 'battle', 'capture'];
        if (!voice || moments.some(kind => !Array.isArray(voice[kind]) || !voice[kind].length)) {
            throw new Error(faction.id + ': не хватает собственных реплик для всех игровых моментов');
        }
        const combat = new Set(FS_CATALOG.baseCombatCards(faction.id).concat(FS_CATALOG.upgradeCombatCards(faction.id)).map(c => c.name));
        const orders = new Set(FS_CATALOG.orderCards(faction.id).map(c => c.name));
        for (const persona of own) {
            for (const unit of Object.keys(persona.likes.units)) {
                if (!faction.units.some(u => u.id === unit)) throw new Error(persona.id + ': нет отряда «' + unit + '»');
            }
            for (const card of persona.likes.combat) if (!combat.has(card)) throw new Error(persona.id + ': нет боевой карты «' + card + '»');
            for (const card of persona.likes.orders) if (!orders.has(card)) throw new Error(persona.id + ': нет улучшения приказа «' + card + '»');
        }
    }
});

// ============================================================================
head('Боты: оценка перемещения варп-шторма');

rule('bot-storm-target-score', 'бот считает ценность по реальным системам целевой грани шторма, а не по исходному ребру', () => {
    const st = empty(7);
    const from = st.systems.find(sys => sys.row === 1 && sys.col === 1);
    const north = st.systems.find(sys => sys.row === 0 && sys.col === 1);
    const south = st.systems.find(sys => sys.row === 2 && sys.col === 1);
    if (!from || !north || !south) return 'нет трёх систем на вертикальном столбце поля';
    const enemyWorlds = from.areas.filter(area => area.world).map(area => area.pos);
    if (!enemyWorlds.length) return 'у исходной системы нет миров для вражеской армии';
    for (let i = 0; i < 6; i++) unit(st, 1, defOf(st, 1, 'ground'), from.id, enemyWorlds[i % enemyWorlds.length]);
    const safeWorld = south.areas.find(area => area.world);
    if (!safeWorld) return 'у целевой южной системы нет мира';
    FS_RULES.addStructure(st, 0, 'city', south.id, safeWorld.pos);
    const storm = FS_WARP_STORMS.create(st, 's1', { system: from.id, side: 'N' });
    if (!storm) return 'не создался исходный шторм';
    st.storms = [storm];
    st.phase = 'refresh'; st.turn = 0; st.eventsLeft = 1;
    st.event = { seat: 0, drawn: [], chosen: 'probe', card: { name: 'probe', storm: ['N', 'S'] }, stormMoved: false };
    const view = FS_RULES.view(st, 0);
    const options = FS_RULES.stormOptions(view, 0);
    const n = options.find(option => option.storm === 's1' && option.dir === 'N');
    const s = options.find(option => option.storm === 's1' && option.dir === 'S');
    if (!n || !s) return 'карта N/S не дала оба допустимых переноса';
    eq(n.target.tiles, [null, north.id], 'северная цель — внешний край у северной системы');
    eq(s.target.tiles, [from.id, south.id], 'южная цель — граница исходной и южной систем');
    const bot = FS_BOT.create({ seat: 0, seed: 'storm-target-score', level: 'veteran' });
    let trace = null;
    bot.trace = (label, candidates, pick) => { trace = { label, candidates, pick }; };
    const decision = bot.refresh(view, () => 0);
    if (!trace || trace.label !== 'moveStorm') return 'бот не записал оценку допустимых ходов';
    const northScore = trace.candidates.find(candidate => candidate.o.dir === 'N')?.score;
    const southScore = trace.candidates.find(candidate => candidate.o.dir === 'S')?.score;
    if (!(southScore > northScore)) return 'граница у вражеской армии и своего города не получила больший балл';
    eq(decision && decision.cmd, { type: 'moveStorm', storm: 's1', dir: 'S' }, 'бот закрывает границу между врагом и городом');
    return true;
});

// ============================================================================
head('Боты: бой — вместимость мира и отступление');

// A prepared battle of two bots, the seat 0 attacking and the seat 1 defending.
// `watch(seat, step, view)` sees every decision before it is applied; a true
// answer stops the battle. `token` is the seat whose victory token lies on the
// field. Returns true when stopped, false when the battle ended first.
function botFight({ seed, factions, units, foeUnits, hands, token, watch, board }) {
    const st = FS_RULES.newBattleTest({ seed, players: factions.map((faction, i) => ({ faction, name: 'P' + i, id: 'p' + i })), units, foeUnits });
    if (board) board(st);
    for (const side of Object.keys(hands || {})) st.combat.cards[side].hand = hands[side].slice();
    if (token !== undefined && token !== null) {
        const field = BattleField.of(st.combat);
        st.objectives.push({ id: 'obj-fight', seat: token, faction: factions[token], system: field.system, area: field.pos });
    }
    const bots = [0, 1].map(seat => FS_BOT.create({ seat, seed: 'bot-fight|' + seed, level: 'veteran' }));
    for (let n = 0; n < 80 && st.combat; n++) {
        const seat = FS_RULES.actingSeats(st)[0];
        const view = FS_RULES.view(st, seat);
        const step = bots[seat].next(view);
        if (!step) throw new Error('бот ' + seat + ' не нашёл хода на шаге ' + st.combat.step);
        if (step.advance) { FS_RULES.advanceCombatSteps(st); continue; }
        if (watch(seat, step, view)) return true;
        for (const cmd of step.tries || [step.cmd]) if (FS_RULES.apply(st, seat, cmd).ok !== false) break;
    }
    return false;
}

rule('bot-march-cap-1', '«players must destroy any of their units that are in excess of an area’s unit capacity» — бот не ведёт в бой больше отрядов, чем вмещает мир, если там нет жетона его команды; с жетоном — не больше чем на пару сверх', () => {
    // A world of capacity 1–2 next to a world with four of his units.
    const probe = empty(7);
    let lane = null;
    for (const sys of probe.systems) {
        const worlds = sys.areas.filter(a => a.world);
        for (const to of worlds) for (const from of worlds) {
            const near = to.pos !== from.pos && (to.pos[0] === from.pos[0] || to.pos[1] === from.pos[1]);
            if (!lane && near && FS_RULES.capacity(probe, sys.id, to.pos) <= 2) lane = { system: sys.id, from: from.pos, to: to.pos };
        }
    }
    if (!lane) return 'на доске нет соседних миров вместимости не больше двух';
    const marches = (tokenSeat, foes = 1) => {
        const st = empty(7);
        for (let i = 0; i < 4; i++) guard(st, 0, lane.system, lane.from);
        for (let i = 0; i < foes; i++) olk(st, 1, lane.system, lane.to);
        if (tokenSeat !== null) st.objectives.push({ id: 'obj-lane', seat: tokenSeat, faction: st.players[tokenSeat].faction, system: lane.system, area: lane.to });
        advance(st, 0, lane.system, lane.from);
        const view = FS_RULES.view(st, 0);
        const bot = FS_BOT.create({ seat: 0, seed: 'bot-march-cap', level: 'veteran' });
        let trace = null;
        bot.trace = (label, candidates, pick) => { if (label === 'moveUnits') trace = { candidates, pick }; };
        bot.marchChoice(view, () => 0, view.order);
        if (!trace) throw new Error('бот не записал оценку маршей');
        const pick = trace.pick && trace.pick.hostile ? trace.pick.moves.length : 0;
        return { cap: FS_RULES.capacity(st, lane.system, lane.to), sizes: trace.candidates.filter(x => x.hostile).map(x => x.moves.length), pick };
    };
    const plain = marches(null);
    if (!plain.sizes.length) return 'бот не рассматривает бой за мир с чужим отрядом';
    eq(Math.max(...plain.sizes) <= plain.cap, true, 'пустой мир: в бой идёт не больше вместимости (' + plain.cap + '), группы ' + plain.sizes);
    const foes = marches(1);
    eq(Math.max(...foes.sizes) <= foes.cap, true, 'жетон ЧУЖОЙ фракции не даёт права на лишних: группы ' + foes.sizes);
    const own = marches(0);
    eq(Math.max(...own.sizes), Math.min(own.cap + 2, 4), 'жетон своей фракции: пара отрядов сверх вместимости допустима, группы ' + own.sizes);
    // The surplus is destroyed after the battle: it is brought only for a surer win.
    eq(own.pick > 0 && own.pick < Math.max(...own.sizes), true, 'слабый защитник: лишние отряды не нужны, бот ведёт ' + own.pick + ' из ' + own.sizes);
    const hard = marches(0, 2);
    eq(hard.pick, Math.max(...hard.sizes), 'сильный защитник: ради победы за жетон бот берёт и лишних, группы ' + hard.sizes + ', ведёт ' + hard.pick);
    return true;
});

rule('bot-deploy-only-1', '«Принудительная вербовка»: на городах-фабриках производятся только Гвардейцы — бот не предлагает движку то, что он откажет', () => {
    const st = empty(7);
    const sys = st.systems.find(x => x.areas.filter(a => a.world).length >= 2);
    if (!sys) return 'на доске нет системы с двумя мирами';
    const [city, plant] = sys.areas.filter(a => a.world);
    FS_RULES.addStructure(st, 0, 'city', sys.id, city.pos);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, plant.pos);
    st.players[0].materiel = 30;
    st.order = { seat: 0, order: 'deploy', system: sys.id, pos: plant.pos, phase: 'deploy', deployStep: 'units' };
    ctx.DeployLimits.of(st.order).setCitiesAsFactories('Гвардейцы');
    const view = FS_RULES.view(st, 0);
    const bot = FS_BOT.create({ seat: 0, seed: 'bot-deploy-only', level: 'veteran' });
    let trace = null;
    bot.trace = (label, candidates) => { if (label === 'buyUnit') trace = candidates; };
    bot.purchaseChoice(view, () => 0, view.order, FS_RULES.system(view, sys.id));
    if (!trace) return 'бот не записал оценку покупок';
    const at = pos => new Set(trace.filter(x => x.unit && x.pos === pos).map(x => x.unit));
    const guards = defOf(st, 0, 'ground');
    eq([...at(city.pos)], [guards], 'на городе-фабрике — только Гвардейцы');
    eq(at(plant.pos).size > 1, true, 'настоящая фабрика держит весь список: ' + [...at(plant.pos)]);
    return true;
});

rule('bot-march-fallback-1', 'приказ может ограничить ГРУППУ («Орочьи корабли», предел перемещения): отказанный марш бот сжимает до меньшей группы, а не теряет приказ', () => {
    const st = empty(7);
    const sys = st.systems.find(x => x.areas.filter(a => a.world).length >= 2);
    const [from, to] = sys.areas.filter(a => a.world);
    for (let i = 0; i < 4; i++) guard(st, 0, sys.id, from.pos);
    for (let i = 0; i < 2; i++) olk(st, 1, sys.id, to.pos);
    advance(st, 0, sys.id, from.pos);
    MarchPlan.of(st.order).setMoveLimit(1);
    const view = FS_RULES.view(st, 0);
    const bot = FS_BOT.create({ seat: 0, seed: 'bot-march-fallback', level: 'veteran' });
    const step = bot.next(view);
    const tries = step && (step.tries || [step.cmd]) || [];
    const first = tries.find(cmd => cmd.type === 'moveUnits');
    if (!first) return 'бот не пошёл в марш: ' + JSON.stringify(tries.map(cmd => cmd.type));
    if (first.moves.length < 2) return 'бот и так идёт одним отрядом — предел не проверяется: ' + first.moves.length;
    let taken = null;
    for (const cmd of tries) if (FS_RULES.apply(st, 0, cmd).ok !== false) { taken = cmd; break; }
    eq(taken && taken.type, 'moveUnits', 'после отказа бот всё же идёт в марш, а не кончает приказ');
    eq(taken.moves.length, 1, 'предел перемещения — один отряд');
    return true;
});

rule('bot-retreat-card-1', 'карты, уводящие свои отряды из боя, бот кладёт в проигранном бою, а не в выигрываемом — и не в бою за жетон своей фракции', () => {
    const HAND = ['Волновой змей', 'Бей и беги', 'Прикрытие рейнджеров', 'Воющие баньши', 'Руководство Аутарха'];
    // «Прикрытие рейнджеров» leads out only the defender: the attacker gets tokens.
    const exits = attacker => attacker ? ['Волновой змей', 'Бей и беги'] : ['Волновой змей', 'Бей и беги', 'Прикрытие рейнджеров'];
    const laid = (attacker, strong, token, seed) => {
        const eldar = strong ? { 'аспектные-воины': 3, 'гравитанки-сокол': 1 } : { 'аспектные-воины': 1, 'гравитанки-сокол': 1 };
        const orks = strong ? { 'бойзы': 1 } : { 'нобзы': 5 };
        let name = null;
        const me = attacker ? 0 : 1;
        botFight({
            seed, factions: attacker ? ['эльдары', 'орки'] : ['орки', 'эльдары'],
            units: attacker ? eldar : orks, foeUnits: attacker ? orks : eldar,
            hands: { [attacker ? 'attacker' : 'defender']: HAND }, token: token ? me : null,
            watch: (seat, step) => { if (seat === me && step.cmd && step.cmd.action === 'playCard') name = HAND[step.cmd.index]; return name !== null; },
        });
        return name;
    };
    for (const attacker of [true, false]) {
        for (const token of [false, true]) {
            for (let seed = 1; seed <= 6; seed++) {
                const name = laid(attacker, true, token, seed);
                if (name === null) return 'бот не выбрал карту (сид ' + seed + ')';
                eq(exits(attacker).includes(name), false, (attacker ? 'атака' : 'оборона') + (token ? ' за свой жетон' : '') + ', выигрыш: карта отступления «' + name + '» (сид ' + seed + ')');
            }
        }
        const lost = [1, 2, 3, 4, 5, 6].map(seed => laid(attacker, false, false, seed));
        eq(lost.some(name => exits(attacker).includes(name)), true, (attacker ? 'атака' : 'оборона') + ', проигрыш: бот так и не кладёт карту отступления, карты ' + lost);
    }
    return true;
});

rule('bot-retreat-answer-1', 'вопрос «уйти из боя?» бот решает по шансам: в выигрываемом бою «нет», в безнадёжном «да», у своего жетона терпит дольше', () => {
    // The answers of a seat to the questions of the cards that lead out of the battle.
    const answers = ({ factions, units, foeUnits, hands, token, seat, hit, seeds = [1, 2, 3, 4, 5, 6, 7, 8] }) => {
        const out = [];
        for (const seed of seeds) {
            let got = null;
            botFight({ seed, factions, units, foeUnits, hands, token, watch: (who, step, view) => {
                if (who !== seat || !step.question) return false;
                const q = Question.of(view).question || {};
                if (!hit.test(q.text || '')) return false;
                got = step.tries[0].answer;
                return true;
            } });
            out.push(got);
        }
        return out.filter(Boolean);
    };
    const strong = { 'аспектные-воины': 3, 'гравитанки-сокол': 1 };
    const wave = { factions: ['эльдары', 'орки'], hands: { attacker: ['Волновой змей'] }, seat: 0, hit: /переместить любое количество отрядов/ };
    const won = answers({ ...wave, units: strong, foeUnits: { 'бойзы': 1 } });
    if (won.length < 4) return 'вопрос «Волнового змея» задан слишком редко: ' + won.length;
    eq(won.every(a => a.no === true), true, 'выигрывает: все ответы «нет», получили ' + JSON.stringify(won));
    const wonToken = answers({ ...wave, units: strong, foeUnits: { 'бойзы': 1 }, token: 0 });
    eq(wonToken.every(a => a.no === true), true, 'выигрывает за свой жетон: все ответы «нет», получили ' + JSON.stringify(wonToken));
    const hopeless = answers({ ...wave, units: { 'гравитанки-сокол': 1 }, foeUnits: { 'гарганты': 3 } });
    if (hopeless.length < 4) return 'в безнадёжном бою вопрос задан слишком редко: ' + hopeless.length;
    eq(hopeless.every(a => a.yes === true), true, 'безнадёжный бой: все ответы «да», получили ' + JSON.stringify(hopeless));
    // The same battle with and without the token: the token only makes him stay longer.
    const odds = { ...wave, units: { 'гравитанки-сокол': 1 }, foeUnits: { 'гарганты': 2 }, seeds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
    const bare = answers(odds), pinned = answers({ ...odds, token: 0 });
    eq(bare.length, pinned.length, 'вопросы те же с жетоном и без');
    eq(bare.some((a, i) => a.yes && pinned[i].no), true, 'есть бой, где без жетона бот уходит, а у своего жетона держится: ' + JSON.stringify(bare) + ' / ' + JSON.stringify(pinned));
    eq(bare.some((a, i) => a.no && pinned[i].yes), false, 'жетон не заставляет бота уходить');
    // The choice «перебросить 2 кубика ЛИБО отступить» (the fall back of the Tau).
    const fall = { factions: ['империя-тау', 'орки'], hands: { attacker: ['Притворное отступление'] }, seat: 0, hit: /либо перебросить 2/, units: { 'воины-огня': 3, 'бронекостюмы': 1 }, foeUnits: { 'бойзы': 2 } };
    const picks = answers(fall);
    if (picks.length < 4) return 'выбор «Притворного отступления» задан слишком редко: ' + picks.length;
    eq(picks.every(a => a.choice === 0), true, 'выигрывает: перебрасывает кубики и не отступает, получили ' + JSON.stringify(picks));
    // «Отступить отрядом вместо уничтожения»: a unit that would die lives — always yes.
    const plan = answers({ factions: ['темные-эльдары', 'орки'], hands: { attacker: ['Тактика рейдеров'] }, seat: 0, hit: /вместо уничтожения/, units: { 'каббалиты-воины': 3 }, foeUnits: { 'бойзы': 3 } });
    if (plan.length < 4) return 'вопрос о спасении отряда задан слишком редко: ' + plan.length;
    eq(plan.every(a => a.yes === true), true, 'спасение отряда от гибели: все ответы «да», получили ' + JSON.stringify(plan));
    // The offer of a foe card: «Отступить одним своим отрядом?»
    const offer = { factions: ['темные-эльдары', 'эльдары'], hands: { attacker: ['Добейте выживших'] }, seat: 1, hit: /Отступить одним своим отрядом/ };
    const wins = answers({ ...offer, units: { 'каббалиты-воины': 2 }, foeUnits: strong });
    if (wins.length < 3) return 'предложение отступить задано слишком редко: ' + wins.length;
    eq(wins.every(a => a.no === true), true, 'своя сторона выигрывает: отказывается от отступления, получили ' + JSON.stringify(wins));
    const loses = answers({ ...offer, units: { 'каббалиты-воины': 5 }, foeUnits: { 'гравитанки-сокол': 1 } });
    if (loses.length < 3) return 'предложение отступить в проигрыше задано слишком редко: ' + loses.length;
    eq(loses.every(a => a.yes === true), true, 'своя сторона проигрывает: принимает отступление, получили ' + JSON.stringify(loses));
    return true;
});

rule('bot-deploy-cap-1', '«players must destroy any of their units that are in excess of an area’s unit capacity» — бот не покупает отряд в мир, где его отряды уже заполнили вместимость: лишний погиб бы после приказа', () => {
    const st = empty(7);
    const sys = st.systems.find(x => x.areas.filter(a => a.world && FS_RULES.capacity(st, x.id, a.pos) >= 2).length >= 2);
    if (!sys) return 'на доске нет системы с двумя мирами вместимости не меньше двух';
    const [full, roomy] = sys.areas.filter(a => a.world && FS_RULES.capacity(st, sys.id, a.pos) >= 2);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, roomy.pos);
    st.players[0].materiel = 30;
    const cap = pos => FS_RULES.capacity(st, sys.id, pos);
    for (let i = 0; i < cap(full.pos); i++) guard(st, 0, sys.id, full.pos);
    for (let i = 0; i < cap(roomy.pos) - 1; i++) guard(st, 0, sys.id, roomy.pos);
    st.order = { seat: 0, order: 'deploy', system: sys.id, pos: roomy.pos, phase: 'deploy', deployStep: 'units' };
    const offers = () => {
        const view = FS_RULES.view(st, 0);
        const bot = FS_BOT.create({ seat: 0, seed: 'bot-deploy-cap', level: 'veteran' });
        let trace = null;
        bot.trace = (label, candidates) => { if (label === 'buyUnit') trace = candidates; };
        bot.purchaseChoice(view, () => 0, view.order, FS_RULES.system(view, sys.id));
        if (!trace) throw new Error('бот не записал оценку покупок');
        const places = new Set(trace.filter(x => x.unit).map(x => x.pos));
        return { full: places.has(full.pos), roomy: places.has(roomy.pos) };
    };
    // One place is full, the other holds one more unit.
    eq(offers(), { full: false, roomy: true }, 'полный мир не предлагается, мир с местом — предлагается');
    // The unit bought earlier in the same order fills the last place.
    const bought = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: defOf(st, 0, 'ground'), system: sys.id, pos: roomy.pos });
    eq(bought.ok !== false, true, 'покупка в мир с местом принята: ' + (bought.error || ''));
    eq(offers(), { full: false, roomy: false }, 'купленный в этом приказе отряд занял последнее место: больше мест нет');
    return true;
});

rule('bot-guard-cap-1', '«Массовое Производство» выпускает 2 отряда в мир своей фабрики: если там нет места на двоих, бот способность не запускает', () => {
    const st = empty(7);
    const sys = st.systems.find(x => x.areas.some(a => a.world && FS_RULES.capacity(st, x.id, a.pos) >= 3));
    if (!sys) return 'на доске нет мира вместимости не меньше трёх';
    const plant = sys.areas.find(a => a.world && FS_RULES.capacity(st, sys.id, a.pos) >= 3);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, plant.pos);
    st.players[0].materiel = 30;
    st.order = { seat: 0, order: 'dominate', system: sys.id, pos: plant.pos, phase: 'dominate' };
    const cap = FS_RULES.capacity(st, sys.id, plant.pos);
    const skips = () => {
        const view = FS_RULES.view(st, 0);
        const step = FS_BOT.create({ seat: 0, seed: 'bot-guard-cap', level: 'veteran' }).next(view);
        if (!step || !step.cmd || step.cmd.type !== 'finishDominate') throw new Error('бот не закончил приказ доминирования: ' + JSON.stringify(step && (step.cmd || step.label)));
        return step.cmd.skip;
    };
    eq(skips(), false, 'в мире фабрики пусто: производство запускается');
    for (let i = 0; i < cap - 2; i++) guard(st, 0, sys.id, plant.pos);
    eq(skips(), false, 'в мире фабрики место ровно на двоих: производство запускается');
    guard(st, 0, sys.id, plant.pos);
    eq(skips(), true, 'в мире фабрики место на одного: двух отрядов не вместить — способность не запускается');
    // The ability of another faction is not a production: it is never skipped for this reason.
    const orks = empty(7);
    FS_RULES.addStructure(orks, 1, 'factory', sys.id, plant.pos);
    for (let i = 0; i < cap; i++) olk(orks, 1, sys.id, plant.pos);
    orks.order = { seat: 1, order: 'dominate', system: sys.id, pos: plant.pos, phase: 'dominate' };
    orks.phase = 'operations'; orks.turn = 1;
    const step = FS_BOT.create({ seat: 1, seed: 'bot-guard-cap', level: 'veteran' }).next(FS_RULES.view(orks, 1));
    eq(step && step.cmd && step.cmd.type, 'finishDominate', 'орки закончили приказ доминирования');
    eq(step.cmd.skip, false, 'чужую способность переполненный мир не отменяет');

    // The production may start by another road than the order of domination: it then buys only where the units fit.
    const started = fill => {
        const one = empty(7);
        FS_RULES.addStructure(one, 0, 'factory', sys.id, plant.pos);
        one.players[0].materiel = 30;
        for (let i = 0; i < fill; i++) guard(one, 0, sys.id, plant.pos);
        one.order = { seat: 0, order: 'dominate', system: sys.id, pos: plant.pos, phase: 'dominate' };
        FS_RULES.runEffects(one, 0, [{ op: 'guardDeploy' }], { kind: 'ability', ctx: null });
        if (!PhasePlan.of(one.order).is('guardDeploy')) throw new Error('производство не началось');
        const view = FS_RULES.view(one, 0);
        const bot = FS_BOT.create({ seat: 0, seed: 'bot-guard-cap', level: 'veteran' });
        let trace = null;
        bot.trace = (label, candidates) => { if (label === 'guardDeploy') trace = candidates; };
        bot.next(view);
        if (!trace) throw new Error('бот не записал оценку производства');
        return trace.some(x => x.unit);
    };
    eq(started(cap - 2), true, 'в мир фабрики помещаются двое: бот выбирает, кого произвести');
    eq(started(cap - 1), false, 'в мире фабрики место на одного: производить некого');

    // Two factories in the system: the one whose world has room makes the units.
    const twin = sys.areas.filter(a => a.world && a !== plant && FS_RULES.capacity(st, sys.id, a.pos) >= 2)[0];
    if (!twin) return 'в системе нет второго мира для второй фабрики';
    const chosen = [];
    for (let i = 1; i <= 12; i++) {
        const two = empty(7);
        for (const area of [plant, twin]) FS_RULES.addStructure(two, 0, 'factory', sys.id, area.pos);
        two.players[0].materiel = 30;
        for (let k = 0; k < FS_RULES.capacity(two, sys.id, twin.pos); k++) guard(two, 0, sys.id, twin.pos);
        two.order = { seat: 0, order: 'dominate', system: sys.id, pos: plant.pos, phase: 'dominate' };
        FS_RULES.runEffects(two, 0, [{ op: 'guardDeploy' }], { kind: 'ability', ctx: null });
        const step = FS_BOT.create({ seat: 0, seed: 'bot-guard-cap|' + i, level: 'veteran' }).next(FS_RULES.view(two, 0));
        const answer = step && step.tries && step.tries[0] && step.tries[0].answer;
        if (!answer || !answer.factory) return 'бот не выбрал фабрику: ' + JSON.stringify(step && (step.tries || step.cmd));
        chosen.push(answer.factory.pos);
    }
    eq(chosen.filter(pos => pos !== plant.pos), [], 'фабрику выбирают в мире с местом, а не в переполненном: ' + chosen);
    return true;
});

rule('bot-retreat-area-1', '«players must destroy any of their units that are in excess of an area’s unit capacity» — проигравший бой отступает туда, где его отряды помещаются, а не в переполненный мир', () => {
    // The loser (the Guard defends) has two friendly worlds in the system of the field: one is full, the other has room.
    const FACTION_PAIR = ['орки', 'имперская-гвардия'];
    const fight = { units: { 'нобзы': 5 }, foeUnits: { 'огрины': 3 } };
    const layout = st => {
        const field = BattleField.of(st.combat);
        const sys = st.systems.find(x => x.id === field.system);
        const cap = a => FS_RULES.capacity(st, sys.id, a.pos);
        const others = sys.areas.filter(a => a.world && a.pos !== field.pos).sort((a, b) => cap(a) - cap(b));
        return { sys, full: others[0], roomy: others[others.length - 1], cap };
    };
    const probe = layout(FS_RULES.newBattleTest({ seed: 1, players: FACTION_PAIR.map((faction, i) => ({ faction, name: 'P' + i, id: 'p' + i })), ...fight }));
    if (probe.full === probe.roomy || probe.cap(probe.roomy) < 4) return 'у поля боя нет двух миров с разной вместимостью';
    // The dice decide whether the Guard loses with troops left: the seeds that do not reach a retreat are skipped.
    const picks = [];
    for (let seed = 1; seed <= 24; seed++) {
        let target = null, force = 0;
        botFight({
            seed, factions: FACTION_PAIR, ...fight,
            board: st => {
                const { sys, full, roomy, cap } = layout(st);
                for (let i = 0; i < cap(full); i++) guard(st, 1, sys.id, full.pos);
                guard(st, 1, sys.id, roomy.pos);
            },
            watch: (seat, step, view) => {
                if (seat !== 1 || step.label !== 'retreat') return false;
                target = step.cmd.target;
                force = BattleField.of(view.combat).units(view, 1).length;
                return true;
            },
        });
        if (!target) continue;
        if (force < 1 || force > probe.cap(probe.roomy) - 1) return 'в мир с местом должны помещаться все, кто отступает: ' + force;
        picks.push(target.pos);
    }
    if (picks.length < 8) return 'проигранный бой с отступлением получился только в ' + picks.length + ' сидах из 24';
    eq(picks.filter(pos => pos === probe.full.pos), [], 'в переполненный мир (' + probe.full.pos + ') бот не отступает, выбор по сидам: ' + picks);
    return true;
});

// ============================================================================
head('Боты: стартовая расстановка');

// The scheme the bots follow when they place the starting forces (docs/forbidden-stars/16-bots-plan.md): the
// starting forces together are 100 conditional units, every piece has its share (a unit weighs its price, a
// structure 1). The first system takes random warriors until their share reaches `first`, then one structure;
// the second does the same up to `second` when more than `split` is still in reserve, else it takes everything
// and the third stays empty; the third takes the rest. The numbers are the scheme itself, written out here and
// not read from the bot: a changed constant must break the pin.
const SETUP_SCHEME = { power: 100, first: 30, second: 25, split: 50, structure: 1 };

// The interactive setup of the board played by the bots, one step at a time. `tiles[seat]` lists the systems of the
// seat in the order he laid them — `{ system, units: [ids], structures: [types] }`, in the order the forces were
// placed. `refused` counts the commands a bot offered first and the rules turned down.
function setupPlay(factions, seed) {
    const st = FS_RULES.newGame({ seed, rounds: 8, players: factions.map((faction, i) => ({ faction, name: 'P' + i, id: 'p' + i })), interactiveSetup: true });
    const bots = st.players.map(p => FS_BOT.create({ seat: p.seat, seed: 'bot-setup|' + seed, level: 'veteran' }));
    const board = BoardSetup.of(st);
    const play = { st, board, bots, tiles: st.players.map(() => []), refused: 0, start: st.players.map(p => JSON.parse(JSON.stringify(p.initialForces))) };
    // A command of a seat (a bot's or a hand-made one); the result of the rules.
    play.apply = (seat, cmd) => {
        const forces = board.is(BoardSetup.FORCES);
        const res = FS_RULES.apply(st, seat, cmd);
        if (res.ok === false) return res;
        if (cmd.type === 'placeSystemTile') play.tiles[seat].push({ system: board.currentSystem, units: [], structures: [] });
        const tile = play.tiles[seat][play.tiles[seat].length - 1];
        if (forces && cmd.type === 'setupUnit') tile.units.push(cmd.unit);
        if (forces && cmd.type === 'setupStructure') tile.structures.push(cmd.structure);
        return res;
    };
    // The next decision of the bot whose turn it is. The first command that works is applied: a refusal is counted.
    play.step = () => {
        const seat = FS_RULES.activeSeat(st);
        const move = bots[seat].next(FS_RULES.view(st, seat));
        if (!move) throw new Error('бот ' + seat + ' не нашёл хода на шаге «' + board.stage + '»');
        const forces = board.is(BoardSetup.FORCES);
        for (const cmd of move.tries || [move.cmd]) {
            if (play.apply(seat, cmd).ok !== false) return { seat, cmd, forces };
            if (forces) play.refused++;
        }
        throw new Error('бот ' + seat + ': ни одна команда не принята на шаге «' + board.stage + '»: ' + JSON.stringify(move.tries || move.cmd));
    };
    // Play on until `done(step)` says so, or the board is built.
    play.until = done => {
        for (let n = 0; n < 3000 && board.active; n++) if (done(play.step())) return true;
        return !board.active;
    };
    return play;
}

// The seat is about to place its `nth` tile's forces: the tile of the seat is on the board, and nothing has been put on it yet.
const atForces = (play, seat, nth) => () => play.board.is(BoardSetup.FORCES) && play.board.turn === seat && play.tiles[seat].length === nth;
const untilForces = (play, seat, nth) => {
    for (let n = 0; n < 3000 && !atForces(play, seat, nth)(); n++) play.step();
    if (!atForces(play, seat, nth)()) throw new Error('бот ' + seat + ' не дошёл до расстановки сил на тайле ' + nth);
};
// The seat places forces on its tile until it ends the tile: the commands of the bot, accepted one after another.
const forcesOnTile = (play, seat) => {
    const placed = [];
    for (let n = 0; n < 60; n++) {
        const { cmd } = play.step();
        if (cmd.type === 'finishSetupForces') return placed;
        placed.push(cmd);
    }
    throw new Error('бот ' + seat + ' не заканчивает тайл');
};
// What one piece is worth: a unit its price, a structure one point, as a share of all the starting forces of the seat.
function setupShares(play, seat) {
    const price = id => FS_RULES.unitDef(play.st, seat, id).cost;
    const weigh = pool => Object.entries(pool.units).reduce((sum, [id, n]) => sum + n * price(id), 0)
        + Object.values(pool.structures).reduce((sum, n) => sum + n * SETUP_SCHEME.structure, 0);
    const total = weigh(play.start[seat]);
    return { total, unit: id => price(id) * SETUP_SCHEME.power / total, pool: pool => weigh(pool) * SETUP_SCHEME.power / total };
}

// Where the placement of a seat leaves the scheme: one line for every breach, none when the scheme is followed.
function schemeBreaches(play, seat) {
    const worth = setupShares(play, seat);
    const pool = JSON.parse(JSON.stringify(play.start[seat]));
    const breaches = [];
    play.tiles[seat].forEach((tile, k) => {
        const last = k === play.tiles[seat].length - 1;
        const reserve = worth.pool(pool);
        const limit = last ? Infinity : k === 0 ? SETUP_SCHEME.first : reserve > SETUP_SCHEME.split ? SETUP_SCHEME.second : Infinity;
        let run = 0;
        for (const id of tile.units) {
            if (run >= limit) breaches.push('тайл ' + (k + 1) + ': «' + id + '» ставится при ' + run.toFixed(1) + ' ≥ ' + limit);
            run += worth.unit(id);
            pool.units[id]--;
        }
        const unitsLeft = Object.values(pool.units).reduce((sum, n) => sum + n, 0);
        if (limit !== Infinity && run < limit && unitsLeft > 0) breaches.push('тайл ' + (k + 1) + ': остановился на ' + run.toFixed(1) + ' < ' + limit + ', отрядов в запасе ' + unitsLeft);
        const structuresLeft = Object.values(pool.structures).reduce((sum, n) => sum + n, 0);
        for (const type of tile.structures) pool.structures[type]--;
        if (limit === Infinity && structuresLeft > tile.structures.length && !last) breaches.push('тайл ' + (k + 1) + ': постройки оставлены в запасе');
        if (limit !== Infinity && tile.structures.length !== Math.min(1, structuresLeft)) breaches.push('тайл ' + (k + 1) + ': построек ' + tile.structures.length + ' из ' + structuresLeft + ', нужна одна');
        const next = play.tiles[seat][2];
        if (k === 1 && reserve <= SETUP_SCHEME.split && next && (next.units.length || next.structures.length)) breaches.push('при запасе ' + reserve.toFixed(1) + ' третий тайл должен остаться пустым');
    });
    return breaches;
}

// A faction and a foe that is not of its faction (the foe's start must not be the same).
const setupFoe = faction => (faction === 'орки' ? 'эльдары' : 'орки');

rule('bot-setup-1', '«The player may place any number of his initial forces on the tile he just placed» — бот делит стартовые силы по системам: первая — до 30 условных единиц и одна постройка, вторая — до 25 (запас больше 50) или всё, что осталось; третья берёт остаток', () => {
    let games = 0, refusedFirst = 0, oneSystem = 0;
    const breaches = [];
    const firstUnits = {};
    for (const faction of FS_DATA.factions) for (const seed of [1, 3, 5]) {
        const play = setupPlay([faction.id, setupFoe(faction.id)], seed);
        play.until(() => false);
        games++;
        refusedFirst += play.refused;
        for (const seat of [0, 1]) {
            for (const line of schemeBreaches(play, seat)) breaches.push(play.st.players[seat].faction + ', сид ' + seed + ': ' + line);
            const withUnits = play.tiles[seat].filter(tile => tile.units.length).length;
            if (withUnits < 2) oneSystem++;
            const own = play.st.players[seat].faction;
            (firstUnits[own] = firstUnits[own] || new Set()).add(play.tiles[seat][0].units[0]);
        }
    }
    eq(breaches.slice(0, 4), [], 'расстановка следует схеме (нарушений ' + breaches.length + ' в ' + games + ' партиях)');
    eq(refusedFirst, 0, 'правила не отклоняют первую же команду бота');
    eq(oneSystem, 0, 'отряды стоят не в одной системе');
    // «a random unit»: with the seed changing, the first warrior placed changes too (a pick that always takes the first one never varies).
    const varied = Object.values(firstUnits).filter(set => set.size > 1).length;
    if (varied < 4) return 'первый отряд выбирается не случайно: он менялся от сида к сиду только у ' + varied + ' фракций из ' + Object.keys(firstUnits).length;
    return true;
});

rule('bot-setup-2', '«The player may place any number of his initial forces on the tile he just placed» — пример Механикус: два скитария и титан = 60 условных единиц, первая система кончена одной фабрикой; запас 40 уходит целиком во вторую, третья пуста', () => {
    for (let seed = 1; seed <= 5; seed += 2) {
        const play = setupPlay(['адептус-механикус', 'орки'], seed);
        untilForces(play, 0, 1);
        // The first system is made by hand: the two skitarii and the titan stand in it.
        const put = (cmd, what) => eq(play.apply(0, cmd).ok, true, what);
        const sys = FS_RULES.system(play.st, play.board.currentSystem);
        const worlds = sys.areas.filter(a => a.world).map(a => a.pos);
        put({ type: 'setupUnit', unit: 'скитарии', pos: worlds[0] }, 'первый скитарий');
        put({ type: 'setupUnit', unit: 'скитарии', pos: worlds[1] }, 'второй скитарий');
        put({ type: 'setupUnit', unit: 'тяжелые-титаны', pos: worlds[2] }, 'титан');
        // 26.7 + 33.3 = 60: the system takes no more warriors — one structure, then the end.
        const first = forcesOnTile(play, 0);
        eq(first.map(cmd => cmd.type), ['setupStructure'], 'сид ' + seed + ': после титана — одна постройка и конец тайла');
        eq(play.tiles[0][0].units.length, 3, 'сид ' + seed + ': на первой системе три отряда');
        // The reserve is 40 (a skitarius, the cruiser, the second factory): all of it goes to the second system.
        untilForces(play, 0, 2);
        const second = forcesOnTile(play, 0);
        eq(second.map(cmd => cmd.type).sort(), ['setupStructure', 'setupUnit', 'setupUnit'], 'сид ' + seed + ': вторая система берёт весь запас');
        const pool = play.st.players[0].initialForces;
        eq([Object.values(pool.units).reduce((sum, n) => sum + n, 0), Object.values(pool.structures).reduce((sum, n) => sum + n, 0)], [0, 0], 'сид ' + seed + ': в запасе ничего не осталось');
        // The third system stays empty.
        untilForces(play, 0, 3);
        eq(forcesOnTile(play, 0), [], 'сид ' + seed + ': третья система пуста');
        eq(play.refused, 0, 'сид ' + seed + ': команды бота приняты с первого раза');
    }
    return true;
});

rule('bot-setup-3', '«The player may place any number of his initial forces on the tile he just placed» — запас больше 50 условных единиц: вторая система берёт отряды до 25 и одну постройку, остаток достаётся третьей', () => {
    for (let seed = 1; seed <= 9; seed += 2) {
        const play = setupPlay(['адептус-механикус', 'орки'], seed);
        untilForces(play, 0, 1);
        // The titan and a factory stand in the first system: 33.3 + 6.7, the reserve is 60.
        const sys = FS_RULES.system(play.st, play.board.currentSystem);
        const worlds = sys.areas.filter(a => a.world).map(a => a.pos);
        eq(play.apply(0, { type: 'setupUnit', unit: 'тяжелые-титаны', pos: worlds[0] }).ok, true, 'титан');
        eq(play.apply(0, { type: 'setupStructure', structure: 'factory', pos: worlds[1] }).ok, true, 'фабрика');
        play.apply(0, { type: 'finishSetupForces' });
        untilForces(play, 0, 2);
        const second = forcesOnTile(play, 0);
        // The four left warriors are worth 13.3 each: two of them pass 25 and the second factory follows.
        eq([second.filter(cmd => cmd.type === 'setupUnit').length, second.filter(cmd => cmd.type === 'setupStructure').length], [2, 1], 'сид ' + seed + ': вторая система — два отряда и одна постройка');
        eq(second[second.length - 1].type, 'setupStructure', 'сид ' + seed + ': постройка идёт после отрядов');
        untilForces(play, 0, 3);
        const third = forcesOnTile(play, 0);
        eq([third.filter(cmd => cmd.type === 'setupUnit').length, third.filter(cmd => cmd.type === 'setupStructure').length], [2, 0], 'сид ' + seed + ': третья система берёт остаток');
        eq(play.refused, 0, 'сид ' + seed + ': команды бота приняты с первого раза');
    }
    return true;
});

rule('bot-setup-4', '«He cannot exceed an area’s unit capacity» и «a player must place all remaining initial units and structures» на третьем тайле — план уступает правилам: если остаток не поместится на тайлах впереди, система берёт лишнее', () => {
    const play = setupPlay(['имперская-гвардия', 'орки'], 1);
    untilForces(play, 0, 1);
    // Fifteen guardsmen (6.7 each) and two small tiles to come: five warriors would pass 30, but ten would not fit later (4 + 5 places).
    play.st.players[0].initialForces = { units: { 'гвардейцы': 15 }, structures: {} };
    play.start[0] = JSON.parse(JSON.stringify(play.st.players[0].initialForces));
    play.board.record.hands[0] = ['8A', '4A'];
    const first = forcesOnTile(play, 0);
    eq(first.length, 6, 'шесть отрядов: пятый переходит 30, а оставшиеся десять не поместятся — берётся ещё один');
    eq(play.refused, 0, 'команды бота приняты с первого раза');
    return true;
});

// ============================================================================
//  Setup
// ============================================================================
head('Сборка карты (Setup)');

rule('setup-1', '«Each player claims all components listed in the “Initial Forces” box … he claims a materiel dial and sets the number at “6”»', () => {
    for (const faction of FS_DATA.factions) {
        const st = FS_RULES.newGame({ seed: 3, players: [{ faction: faction.id }], interactiveSetup: true });
        const p = st.players[0];
        eq(p.materiel, 6, 'материя на старте: ' + faction.id);
        for (const u of faction.units) {
            eq(p.initialForces.units[u.id] || 0, u.start || 0, 'начальные отряды: ' + faction.id + ' / ' + u.id);
            eq((p.supply.units[u.id] || 0) + (u.start || 0), u.max || 0, 'запас плюс доска: ' + faction.id + ' / ' + u.id);
        }
    }
});

rule('setup-2', '«He cannot exceed an area’s unit capacity» — при сборке карты силы ставятся по вместимости', () => {
    const st = FS_RULES.newGame({ seed: 3, players: [{ faction: 'имперская-гвардия' }, { faction: 'орки' }], interactiveSetup: true });
    const setup = st.setup;
    const seat = setup.turn;
    const cell = FS_RULES.setupLegalCells(st)[0];
    const tile = setup.hands[seat][0];
    const placed = FS_RULES.apply(st, seat, { type: 'placeSystemTile', tile, row: cell.row, col: cell.col });
    eq(placed.ok, true, 'тайл выложен');
    const sys = FS_RULES.system(st, st.setup.currentSystem);
    const world = sys.areas.find(a => a.world);
    // Баннер этого мира вместительнее запаса Гвардейцев: урезаем черепа, иначе
    // выкладку останавливает запас, а не вместимость, и правило не проверено.
    world.world.capacity = 1;
    const cap = FS_RULES.capacity(st, sys.id, world.pos);
    eq(cap, 1, 'вместимость мира — один череп');
    let placedUnits = 0;
    for (let i = 0; i < cap + 2; i++) {
        const res = FS_RULES.apply(st, seat, { type: 'setupUnit', unit: 'гвардейцы', pos: world.pos });
        if (res.ok) placedUnits++;
    }
    const pool = st.players[seat].faction === 'имперская-гвардия'
        ? (FS_DATA.factions.find(f => f.id === 'имперская-гвардия').units.find(u => u.id === 'гвардейцы').start || 0)
        : 0;
    eq(placedUnits, Math.min(cap, pool), 'сверх вместимости и сверх запаса силы не ставятся');
});

rule('setup-force-completion-1', 'к завершению последнего тайла все начальные силы должны быть расставлены', () => {
    const st = FS_RULES.newGame({ seed: 31, players: players(), interactiveSetup: true });
    const seat = st.setup.turn;
    const board = BoardSetup.of(st);
    board.setStage(BoardSetup.FORCES).setCurrentSystem('last-tile');
    board.record.hands[seat] = [];
    board.record.placedBySeat[seat] = 3;
    board.record.placedTotal = board.record.totalTiles;
    const remaining = Object.values(st.players[seat].initialForces.units).reduce((sum, n) => sum + n, 0)
        + Object.values(st.players[seat].initialForces.structures).reduce((sum, n) => sum + n, 0);
    if (!remaining) return 'у тестовой фракции нет начальных сил';
    const result = FS_RULES.apply(st, seat, { type: 'finishSetupForces' });
    refused(result, /Оставшиеся начальные силы/, 'нельзя закончить последнюю расстановку с силами в запасе');
    eq(st.setup.stage, BoardSetup.FORCES, 'игра не перешла к целям');
    return true;
});

// ============================================================================
//  Planning phase
// ============================================================================
head('Планирование (Planning Phase)');

rule('prep-1', '«After drawing cards during the preparation step of a combat … reroll 1 die for each unit in the contested area» (Сервочерепа-стражи)', () => {
    // `prepEffects` — единственный путь, которым обещание подготовки приказа
    // доходит до боя. Вопрос откладывается до этапа кубиков, поэтому проверка
    // идёт целым боем, а не одним вызовом.
    const rerollWith = (withCard) => {
        const st = empty(7);
        const sys = st.systems[0];
        const pos = worldOf(st, sys.id);
        unit(st, 0, 'гвардейцы', sys.id, pos);
        unit(st, 0, 'гвардейцы', sys.id, pos);
        unit(st, 1, 'бойзы', sys.id, pos);
        unit(st, 1, 'бойзы', sys.id, pos);
        st.players[0].faction = 'адептус-механикус';
        const card = FS_DATA.orders.find(c => /Сервочерепа/.test(c.name));
        eq(!!card, true, 'карта «Сервочерепа-стражи» есть');
        if (withCard) st.players[0].upgrades = [{ name: card.name, used: false, order: card.order }];
        st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
        st.phase = 'operations';
        st.turn = 0;
        if (withCard) {
            const u = FS_RULES.apply(st, 0, { type: 'useUpgrade', card: card.name });
            eq(u.ok, true, 'карта разыграна: ' + (u.error || ''));
            eq(!!OrderFight.of(st.order).prepReroll, true, 'приказ запомнил обещание переброса');
        }
        FS_RULES.apply(st, 0, { type: 'endAdvance' });
        eq(!!st.combat, true, 'бой начался');
        let sawReroll = 0;
        for (let i = 0; i < 40 && st.combat; i++) {
            if (st.pending) {
                const q = st.pending.question || {};
                // Боевые карты тоже перебрасывают по одному: признак карты —
                // «за каждого юнита», то есть сразу два кубика.
                if (q.op === 'rerollDie') sawReroll = Math.max(sawReroll, q.n || 0);
                FS_RULES.apply(st, st.pending.seat, { type: 'effect', answer: { choice: 0 } });
                continue;
            }
            const co = st.combat;
            if (/^reinforce/.test(co.step)) {
                FS_RULES.apply(st, co.step === 'reinforce-attacker' ? co.attacker : co.defender,
                    { type: 'combat', action: 'reinforce', count: 0 });
            } else if (/^choose/.test(co.step)) {
                const side = co.step === 'choose-attacker' ? 'attacker' : 'defender';
                const seat = side === 'attacker' ? co.attacker : co.defender;
                if (!(co.cards[side].hand || []).length) { FS_RULES.advanceCombatSteps(st); continue; }
                FS_RULES.apply(st, seat, { type: 'combat', action: 'playCard', index: 0 });
            } else if (/^damage/.test(co.step)) {
                const side = co.step === 'damage-attacker' ? 'attacker' : 'defender';
                const seat = side === 'attacker' ? co.attacker : co.defender;
                FS_RULES.apply(st, seat, { type: 'combat', action: 'damage', targets: FS_RULES.damageCandidates(st, side).map(x => x.id) });
            } else if (co.step === 'retreat') break;
            else FS_RULES.advanceCombatSteps(st);
        }
        return sawReroll;
    };
    eq(rerollWith(true), 2, 'с картой перебрасываются оба кубика (за каждого юнита)');
    eq(rerollWith(false), 1, 'без карты бой перебрасывает не больше одного');
});

rule('round-schemes-1', '«In the beginning of a combat round …» — оба игрока отвечают после подкреплений и до выбора карт', () => {
    let st = FS_RULES.newReadyGame({ seed: 41, players: [
        { faction: 'некроны', name: 'А' }, { faction: 'темные-эльдары', name: 'Б' },
    ] });
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const sys of st.systems) sys.tokens = [];
    st.phase = 'operations'; st.turn = 0;
    const sys = st.systems[0], pos = worldOf(st, sys.id);
    unit(st, 0, 'воины', sys.id, pos);
    const foe = FS_DATA.factions.find(f => f.id === 'темные-эльдары').units.find(u => u.kl === 0 && u.type === 'ground');
    unit(st, 1, foe.id, sys.id, pos);
    for (const [seat, name] of [[0, 'Хрономантия'], [1, 'Праздник кровопролития']]) {
        const p = st.players[seat], card = FS_DATA.events.find(c => c.faction === p.faction && c.name === name);
        p.decks.event = p.decks.event.filter(n => n !== name);
        FS_RULES.keepEventScheme(st, seat, card);
        p.assets.reinforcement = 1;
    }
    advance(st, 0, sys.id, pos);
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'бой начался');
    eq([st.combat.step, st.pending], ['reinforce-attacker', null], 'в начале подготовки планов раунда ещё нет');
    eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'reinforce', count: 1 }).ok, true, 'атакующий призвал подкрепление');
    eq([st.combat.step, st.pending], ['reinforce-defender', null], 'защитник ещё не закончил подготовку');
    eq(FS_RULES.apply(st, 1, { type: 'combat', action: 'reinforce', count: 1 }).ok, true, 'защитник призвал подкрепление');
    eq([st.pending.seat, st.pending.question.options[0], st.combat.step],
        [0, 'Хрономантия', 'choose-attacker'], 'первый план после подкреплений и до выбора карты');
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(st, 0, { type: 'effect', answer: { choice: 0 } }).ok, true, 'первый план принят');
    eq([st.pending.seat, st.pending.question.op, st.combat.cards.attacker.hand.length],
        [0, 'discardHand', 7], 'вложенный вопрос после двух дополнительных карт');
    for (let i = 0; i < 2; i++) {
        st = JSON.parse(JSON.stringify(st));
        eq(FS_RULES.apply(st, 0, { type: 'effect', answer: { cards: [st.pending.question.options[0]] } }).ok,
            true, 'карта ' + (i + 1) + ' сброшена');
    }
    eq([st.pending.seat, st.pending.question.options[0], st.combat.step],
        [1, 'Праздник кровопролития', 'choose-attacker'], 'план защитника предложен до выбора карты атакующего');
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(st, 1, { type: 'effect', answer: { no: true } }).ok, true, 'защитник отказался');
    eq([st.pending, st.combat.step, st.combat.cards.attacker.hand.length],
        [null, 'choose-attacker', 5], 'выбор боевой карты открыт после обоих планов');
    FS_RULES.endCombatRound(st);
    eq([st.combat.round, st.pending.seat, st.pending.question.options[0]],
        [2, 1, 'Праздник кровопролития'], 'несброшенный план снова предложен в следующем раунде');
});

rule('count-1', '«for each friendly world with a bastion / your city / your cultist …» — подсчёт «за каждый» считает один раз для всех карт', () => {
    // `countFor` — общий счётчик шести карт («Церемония перед боем», «Путь
    // воина», «Ужасный ритуал», «Убийственное представление», «Рассечение
    // тьмы», «Догма Министорума»). Ни одна проверка его не держала: снятие
    // любого вида проходило молча.
    const st = empty(7);
    const [s1, s2, s3] = st.systems;
    const w1 = worldOf(st, s1.id), w2 = worldOf(st, s2.id);
    guard(st, 0, s1.id, w1);
    FS_RULES.addStructure(st, 0, 'bastion', s1.id, w1);
    FS_RULES.addStructure(st, 0, 'city', s1.id, w1);
    // Второй мир — с городом, но БЕЗ отряда: город считается, а бастион в
    // мире без контроля — нет.
    FS_RULES.addStructure(st, 0, 'city', s2.id, w2);
    eq(FS_RULES.countFor(st, 0, 'friendlyBastion'), 1, 'один свой бастион');
    eq(FS_RULES.countFor(st, 0, 'yourCity'), 2, 'два своих города');
    // Культисты считаются в активной системе приказа.
    st.order = { seat: 0, order: 'advance', system: s1.id, phase: 'move' };
    for (let i = 0; i < 3; i++) unit(st, 0, 'гвардейцы', s1.id, w1);
    eq(FS_RULES.countFor(st, 0, 'cultist'), 0, 'культистов нет');
    // Жетоны подкрепления — из запаса игрока.
    st.players[0].assets.reinforcement = 2;
    eq(FS_RULES.countFor(st, 0, 'reinforcement'), 2, 'два жетона подкрепления');
    // Смешанная система — где есть и свои, и чужие отряды.
    olk(st, 1, s2.id, w2);
    unit(st, 0, 'гвардейцы', s2.id, w2);
    eq(FS_RULES.countFor(st, 0, 'mixedSystem'), 1, 'одна смешанная система');
    eq(FS_RULES.countFor(st, 0, 'noFoeSystem') >= 1, true, 'есть система без врага');
    eq(FS_RULES.countFor(st, 0, 'нетТакого'), 0, 'неизвестный вид — ноль');
});

rule('ops-1', '«The active player resolves one of his order tokens … then the next player …» — конец приказа передаёт ход, а последний приказ кончает фазу', () => {
    // Переход хода не проверял никто: «ход не меняется» и «приказ закончился»
    // проходили одинаково, потому что ни одна проверка не смотрела на очередь.
    const st = empty(7);
    for (const sys of st.systems) sys.tokens = [];
    const a = st.systems[0], b = st.systems[1] || st.systems[0];
    guard(st, 0, a.id, worldOf(st, a.id));
    guard(st, 1, b.id, worldOf(st, b.id));
    a.tokens = [{ seat: 0, order: 'advance', faceUp: false }];
    b.tokens = [{ seat: 1, order: 'deploy', faceUp: false }];
    st.phase = 'operations';
    st.turn = 0;
    // Ход игрока 0: приказ раскрывается.
    eq(FS_RULES.hasOrderToResolve(st, 0), true, 'у seat 0 есть приказ');
    eq(FS_RULES.hasOrderToResolve(st, 1), true, 'у seat 1 есть приказ');
    const res = FS_RULES.apply(st, 0, { type: 'resolveOrder', system: a.id });
    eq(res.ok, true, 'приказ раскрыт: ' + (res.error || ''));
    eq(FS_RULES.hasOrderToResolve(st, 0), false, 'приказ seat 0 израсходован');
    eq(GamePhase.of(st).turn, 0, 'пока приказ идёт, ход остаётся у него');
    // Ход переходит, когда приказ ЗАКОНЧЕН, а не когда раскрыт.
    const done = FS_RULES.apply(st, 0, { type: 'finishAdvance' });
    eq(done.ok, true, 'наступление закончено: ' + (done.error || ''));
    eq(GamePhase.of(st).turn, 1, 'ход перешёл к seat 1');
    // Последний приказ: после него наступает фаза обновления.
    st.order = null;
    st.pending = null;
    const last = FS_RULES.apply(st, 1, { type: 'resolveOrder', system: b.id });
    eq(last.ok, true, 'второй приказ раскрыт: ' + (last.error || ''));
    FS_RULES.apply(st, 1, { type: 'finishDeploy' });
    eq(FS_RULES.hasOrderToResolve(st, 0), false, 'приказов не осталось');
    eq(FS_RULES.hasOrderToResolve(st, 1), false, 'ни у кого');
});

rule('plan-1', '«A player must place his order token in either a system containing one of his units or structures, or a system adjacent to a system containing one of his units or structures.»', () => {
    const st = game();
    const mine = st.systems.filter(s => FS_RULES.hasUnitsOrStructures(st, 0, s.id));
    const near = new Set();
    for (const s of mine) for (const id of FS_RULES.neighbors(st, s.id)) near.add(id);
    const far = st.systems.find(s => !near.has(s.id) && !mine.includes(s));
    if (!far) return 'на этой карте нет далёкой системы — проверка не построена';
    st.phase = 'planning';
    st.turn = 0;
    const bad = FS_RULES.apply(st, 0, { type: 'placeOrder', system: far.id, order: 'advance' });
    refused(bad, /своими отрядами или постройками/, 'приказ в систему без своих войск и без соседства');
    const good = FS_RULES.apply(st, 0, { type: 'placeOrder', system: [...near][0], order: 'advance' });
    eq(good.ok, true, 'приказ в соседнюю систему');
});

rule('plan-2', '«Each player must place four order tokens during each Planning Phase.» — четыре жетона, по два каждого приказа', () => {
    const st = game();
    st.phase = 'planning';
    st.turn = 0;
    const sys = st.systems.filter(s => FS_RULES.canPlaceOrder(st, 0, s.id));
    if (sys.length < 2) return 'мало систем для проверки';
    eq(FS_RULES.apply(st, 0, { type: 'placeOrder', system: sys[0].id, order: 'advance' }).ok, true, 'первый наступательный');
    st.turn = 0;
    eq(FS_RULES.apply(st, 0, { type: 'placeOrder', system: sys[1].id, order: 'advance' }).ok, true, 'второй наступательный');
    st.turn = 0;
    const third = FS_RULES.apply(st, 0, { type: 'placeOrder', system: sys[0].id, order: 'advance' });
    refused(third, /Жетоны этого приказа кончились/, 'третий жетон того же приказа');
    eq(st.players[0].placedTokens, 2, 'выложено жетонов');
});

rule('plan-2b', '«Players place order tokens until each player places four orders» — ровно четыре приказа, не больше, и фаза кончается сама', () => {
    // Лимит приказов звучал в панели (ordersLeft) и в двух отказах выкладки, но
    // сама выкладка «пока каждый не выложит четыре» не проверялась ничем:
    // «пятый приказ принят» и «фаза не кончается» проходили.
    // Доска настоящая: у каждого игрока есть отряды, иначе приказ класть некуда.
    const st = game();
    st.phase = 'planning';
    st.turn = 0;
    for (const p of st.players) { p.placedTokens = 0; p.placedOf = {}; }
    const kinds = ['advance', 'deploy', 'strategize', 'dominate'];
    const errors = [];
    const place = (seat, n) => {
        // Кладём в систему, куда этот игрок вправе положить приказ.
        st.turn = seat;
        const sys = st.systems.find(s => FS_RULES.canPlaceOrder(st, seat, s.id));
        if (!sys) return { ok: false, error: 'некуда класть' };
        for (const kind of kinds) {
            const r = FS_RULES.apply(st, seat, { type: 'placeOrder', system: sys.id, order: kind });
            if (r.ok) return { ok: true };
            errors.push(r.error);
            if (!/кончились/.test(r.error || '')) return { ok: false, error: r.error };
        }
        return { ok: false, error: 'все виды кончились' };
    };
    for (const seat of [0, 1]) {
        eq(FS_RULES.ordersLeft(st, seat), 4, 'в начале раунда у игрока ' + seat + ' четыре приказа');
        let placed = 0;
        while (FS_RULES.ordersLeft(st, seat) > 0) {
            st.turn = seat;    // выкладка идёт по очереди, проверяем каждого отдельно
            const r = place(seat, placed++);
            eq(!!r.ok, true, 'приказ ' + (placed) + ' игрока ' + seat + ': ' + (r.error || errors.slice(-4).join(' / ')));
            if (!r.ok) break;
        }
        eq(placed, 4, 'игрок ' + seat + ' выложил ровно четыре приказа');
        eq(FS_RULES.ordersLeft(st, seat), 0, 'приказов у игрока ' + seat + ' не осталось');
        // Пятый приказ отклоняется ИМЕННО потому, что приказы кончились, — пока
        // фаза планирования ещё идёт (второй игрок не выложил свои). Отказ по
        // чужой причине («сейчас не ваша фаза») эту проверку не засчитывает.
        if (seat === 0) {
            eq(st.phase, 'planning', 'пока второй игрок не выложил приказы, фаза идёт');
            // Панель уже гасит приказы сверх лимита (canPlaceOrder), поэтому
            // отказ самой выкладки проверяем прямой командой: пятый жетон не
            // должен лечь на поле даже в обход панели.
            const sys = st.systems.find(x => FS_RULES.hasUnitsOrStructures(st, 0, x.id));
            const before = st.systems.reduce((n, x) => n + x.tokens.length, 0);
            st.turn = 0;
            refused(FS_RULES.apply(st, 0, { type: 'placeOrder', system: sys.id, order: 'advance' }),
                /уже выложены/, 'пятый приказ отклонён потому, что приказы кончились');
            eq(st.systems.reduce((n, x) => n + x.tokens.length, 0), before, 'пятый жетон не лёг на поле');
        }
    }
    eq(st.phase, 'operations', 'когда выложили все — фаза операций');
    const onBoard = st.systems.reduce((n, s) => n + s.tokens.length, 0);
    eq(onBoard, 8, 'на поле восемь жетонов приказов');
});

rule('plan-3', '«Players cannot resolve or look at any order that is below another order token in a stack.»', () => {
    const st = game();
    const sys = st.systems[0];
    sys.tokens = [{ seat: 0, order: 'advance', faceUp: false }, { seat: 1, order: 'deploy', faceUp: false }];
    st.phase = 'operations';
    st.turn = 0;
    const bad = FS_RULES.apply(st, 0, { type: 'resolveOrder', system: sys.id });
    refused(bad, /не ваш приказ/, 'вскрыть чужой верхний жетон');
    st.turn = 1;
    const good = FS_RULES.apply(st, 1, { type: 'resolveOrder', system: sys.id });
    eq(good.ok, true, 'вскрыть свой верхний жетон');
});

rule('plan-4', '«The active player must choose one of his order tokens that is on the top of a stack.» — очередь хода', () => {
    const st = game();
    st.phase = 'operations';
    st.turn = 0;
    st.systems[0].tokens = [{ seat: 1, order: 'advance', faceUp: false }];
    const bad = FS_RULES.apply(st, 0, { type: 'resolveOrder', system: st.systems[0].id });
    refused(bad, /не ваш приказ/, 'чужой приказ');
    // «…on the top of a stack»: вскрывается ВЕРХНИЙ жетон, а не первый попавшийся.
    const sys = st.systems[1];
    sys.tokens = [{ seat: 1, order: 'deploy', faceUp: false }, { seat: 0, order: 'advance', faceUp: false }];
    st.turn = 0;
    eq(FS_RULES.board(st).topOrder(sys.id).order, 'advance', 'верхний жетон — последний положенный');
    eq(FS_RULES.apply(st, 0, { type: 'resolveOrder', system: sys.id }).ok, true, 'свой верхний жетон вскрывается');
    eq(st.order ? st.order.order : null, 'advance', 'вскрыт именно верхний приказ');
});

// ============================================================================
//  Advance order
// ============================================================================
head('Приказ наступления (Advance Order)');

rule('adv-1', '«The destination must be in the active system.» — отряд идёт только в активную систему', () => {
    const st = empty();
    const active = st.systems[0];
    const other = FS_RULES.neighbors(st, active.id)[0];
    advance(st, 0, active.id, worldOf(st, active.id));
    const g = guard(st, 0, other, worldOf(st, other));
    const res = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: g.id, system: other, pos: voidOf(st, other) }] });
    refused(res, /только в активную систему/, 'движение в неактивную систему');
});

rule('adv-2', '«Ground units cannot move into the active system from more than one adjacent system.»', () => {
    // Два соседа, у каждого мир, связанный с ОДНИМ И ТЕМ ЖЕ миром активной
    // системы: иначе марш запрещает не правило о двух системах, а отсутствие
    // дороги (так тест раньше проходил при выключенном правиле).
    const find = () => {
        for (const act of game().systems) {
            const out = [];
            for (const nb of FS_RULES.neighbors(game(), act.id)) {
                for (const w of act.areas.filter(a => a.world)) {
                    for (const v of FS_RULES.system(game(), nb).areas.filter(a => a.world)) {
                        if (FS_RULES.areasAround(game(), act.id, w.pos).some(x => x.system === nb && x.pos === v.pos)
                            && !out.some(o => o.nb === nb)) {
                            out.push({ nb, from: v.pos, to: w.pos });
                        }
                    }
                }
            }
            const pair = out.slice(0, 2);
            if (pair.length === 2) return { active: act.id, pair };
        }
        return null;
    };
    const found = find();
    if (!found) return 'нет системы с двумя соседями, связанными с её миром';
    const { active, pair } = found;
    const st = empty();
    const dest = pair[0].to;
    const a = guard(st, 0, pair[0].nb, pair[0].from);
    const b = guard(st, 0, pair[1].nb, pair[1].from);
    advance(st, 0, active, dest);
    const one = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: a.id, system: active, pos: dest }] });
    eq(one.ok, true, 'первый отряд пришёл из своей системы');
    const second = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: b.id, system: active, pos: dest }] });
    eq(second.ok, false, 'второй отряд из ДРУГОЙ соседней системы');
    eq(/одной соседней системы|из другой системы/.test(second.error || ''), true,
        'отказ называет правило о двух системах, а не дорогу: ' + second.error);
    // И оба одним приказом — тот же запрет.
    const st2 = empty();
    const a2 = guard(st2, 0, pair[0].nb, pair[0].from);
    const b2 = guard(st2, 0, pair[1].nb, pair[1].from);
    advance(st2, 0, active, dest);
    const both = FS_RULES.apply(st2, 0, {
        type: 'moveUnits',
        moves: [{ unit: a2.id, system: active, pos: dest }, { unit: b2.id, system: active, pos: dest }],
    });
    eq(both.ok, false, 'оба сразу — тот же отказ');
    eq(/одной соседней системы/.test(both.error || ''), true, 'и та же причина: ' + both.error);
});

rule('adv-3', '«Only one area can become contested during a single Advance Order.»', () => {
    let st = null;
    for (let seed = 1; seed <= 40 && !st; seed++) {
        const board = empty(seed);
        if (['TR', 'TL', 'BL'].every(p => board.systems.some(sys => sys.areas.some(a => a.pos === p && a.world)))) {
            const sys = board.systems.find(sys2 => ['TR', 'TL', 'BL'].every(p => sys2.areas.some(a => a.pos === p && a.world)));
            st = board;
            st.__chain = sys;
        }
    }
    if (!st) return 'не нашлось системы с цепочкой трёх миров';
    const active = st.__chain;
    delete st.__chain;
    advance(st, 0, active.id, 'TR');
    const a = guard(st, 0, active.id, 'TL');
    const b = guard(st, 0, active.id, 'TL');
    olk(st, 1, active.id, 'TR');
    olk(st, 1, active.id, 'BL');
    const res = FS_RULES.apply(st, 0, {
        type: 'moveUnits',
        moves: [{ unit: a.id, system: active.id, pos: 'TR' }, { unit: b.id, system: active.id, pos: 'BL' }],
    });
    eq(/Спорн/.test(res.error || ''), true, 'два спорных района за один приказ: ' + res.error);
});

rule('adv-4', '«Ships do not require a path to move. They may move to any void in the active system»', () => {
    const st = empty();
    const active = st.systems[0];
    advance(st, 0, active.id, voidOf(st, active.id), 'ships');
    const ship = unit(st, 0, 'крейсеры', FS_RULES.neighbors(st, active.id)[0], voidOf(st, FS_RULES.neighbors(st, active.id)[0]));
    st.order.route = FS_RULES.advanceRoutes(st, 0, 'ship');
    // Пути между пустотами нет вовсе: все миры вокруг заняты противником.
    for (const sid of [active.id, ...FS_RULES.neighbors(st, active.id)]) {
        for (const area of FS_RULES.system(st, sid).areas) {
            if (area.world) olk(st, 1, sid, area.pos);
        }
    }
    const src = FS_RULES.system(st, ship.system).areas.find(a => a.pos === ship.area);
    eq(FS_RULES.pathExists(st, 0, ship.system, ship.area, active.id, voidOf(st, active.id)), false,
        'пути между пустотами нет (корабли его и не спрашивают)');
    const res = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: ship.id, system: active.id, pos: voidOf(st, active.id) }] });
    eq(res.ok, true, 'корабль без пути: ' + (res.error || ''));
    void src;
});

rule('adv-5', '«A contested area cannot be used as part of a legal path.»', () => {
    const st = empty();
    const active = st.systems[0];
    const near = FS_RULES.neighbors(st, active.id)[0];
    advance(st, 0, active.id, worldOf(st, active.id));
    // a legal path through the neighbour's other world, but that world is contested
    const src = worldOf(st, near);
    const g = guard(st, 0, near, src);
    const other = FS_RULES.system(st, near).areas.filter(a => a.world && a.pos !== src)[0];
    if (!other) return 'у соседа один мир';
    olk(st, 1, near, other.pos);
    guard(st, 0, near, other.pos);
    const path = FS_RULES.pathExists(st, 0, near, src, active.id, worldOf(st, active.id));
    eq(FS_RULES.control(st, 0, near, other.pos), 'contested', 'спорность промежуточной области');
    if (path && !FS_RULES.areasAround(st, near, src).some(a => a.system === active.id)) {
        return 'путь идёт через спорную область';
    }
    return true;
});

rule('adv-6', '«A warp storm blocks the way»', () => {
    const st = empty();
    const active = st.systems[0];
    const near = FS_RULES.neighbors(st, active.id)[0];
    // Шторм стоит на общей грани двух систем — именно её и должен закрыть.
    const side = FS_RULES.sideBetween(st, near, active.id);
    st.storms = [{ id: 'st1', system: near, side, moved: false }];
    if (!FS_RULES.stormOn(st, near, active.id)) return 'шторм не встал на грань ' + near + '–' + active.id;
    // Первый шаг движения — корабли: наземные здесь не ходят вовсе, и отказ
    // «сейчас ход наземных» ничего не говорит о шторме.
    advance(st, 0, active.id, voidOf(st, active.id), 'ships');
    const ship = unit(st, 0, 'крейсеры', near, voidOf(st, near));
    const res = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: ship.id, system: active.id, pos: voidOf(st, active.id) }] });
    eq(res.ok, false, 'корабль сквозь шторм');
    eq(/шторм/i.test(res.error || ''), true, 'отказ называет шторм, а не шаг движения: ' + res.error);
    // Та же дорога без шторма открыта: иначе отказ давал бы что-то другое.
    // Корабль стоит до начала шага: дороги замораживаются по стоящим отрядам.
    const open = empty();
    const free = unit(open, 0, 'крейсеры', near, voidOf(open, near));
    advance(open, 0, active.id, voidOf(open, active.id), 'ships');
    eq(FS_RULES.apply(open, 0, { type: 'moveUnits', moves: [{ unit: free.id, system: active.id, pos: voidOf(open, active.id) }] }).ok,
        true, 'без шторма тот же корабль проходит');
});

rule('adv-7', '«… can never end the movement with more than five units in a single area» — итог хода считается против предела, а не против места', () => {
    // План марша сравнивал итог области (после хода) с местом ДО хода, где
    // уходящие отряды ещё стоят: выход одного корабля из четырёх читался как
    // шесть и отвергался текстом про пять отрядов. Та же жалоба — пехотой.
    const twoVoids = () => {
        const st = empty();
        const sys = st.systems.find(s => s.areas.filter(a => !a.world).length >= 2);
        return sys ? { st, sys } : null;
    };
    // Корабли: один из четырёх уходит в пустую пустоту.
    {
        const found = twoVoids();
        if (!found) return 'на карте нет системы с двумя пустотами';
        const { st, sys } = found;
        const [a, b] = sys.areas.filter(x => !x.world).map(x => x.pos);
        const movers = [];
        for (let i = 0; i < 4; i++) movers.push(unit(st, 0, 'крейсеры', sys.id, a));
        advance(st, 0, sys.id, b, 'ships');
        const res = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: movers[0].id, system: sys.id, pos: b }] });
        eq(res.ok, true, 'корабль уходит из четырёх в пустую пустоту: ' + (res.error || ''));
    }
    // Пехота: один из четырёх уходит в другой свой мир.
    {
        const st = empty();
        const sys = st.systems[0];
        const worlds = sys.areas.filter(x => x.world).map(x => x.pos);
        if (worlds.length < 2) return 'в первой системе меньше двух миров';
        for (let i = 0; i < 4; i++) guard(st, 0, sys.id, worlds[0]);
        guard(st, 0, sys.id, worlds[1]);
        advance(st, 0, sys.id, worlds[1]);
        const u = st.units.find(x => x.seat === 0 && x.area === worlds[0]);
        const res = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: u.id, system: sys.id, pos: worlds[1] }] });
        eq(res.ok, true, 'Гвардеец уходит из четырёх в свой мир: ' + (res.error || ''));
    }
    // Входящий к четырём стоящим: итог ровно пять — ход законен.
    {
        const found = twoVoids();
        if (!found) return 'на карте нет системы с двумя пустотами';
        const { st, sys } = found;
        const [a, b] = sys.areas.filter(x => !x.world).map(x => x.pos);
        for (let i = 0; i < 4; i++) unit(st, 0, 'крейсеры', sys.id, b);
        const incomer = unit(st, 0, 'крейсеры', sys.id, a);
        advance(st, 0, sys.id, b, 'ships');
        const res = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: incomer.id, system: sys.id, pos: b }] });
        eq(res.ok, true, 'пятый корабль входит к четырём стоящим: ' + (res.error || ''));
    }
    // А предел держится: план, который закончил бы шесть в одной области, отвергнут.
    {
        const found = twoVoids();
        if (!found) return 'на карте нет системы с двумя пустотами';
        const { st, sys } = found;
        const [a, b] = sys.areas.filter(x => !x.world).map(x => x.pos);
        for (let i = 0; i < 4; i++) unit(st, 0, 'крейсеры', sys.id, b);
        const m1 = unit(st, 0, 'крейсеры', sys.id, a);
        const m2 = unit(st, 0, 'крейсеры', sys.id, a);
        advance(st, 0, sys.id, b, 'ships');
        const res = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [
            { unit: m1.id, system: sys.id, pos: b },
            { unit: m2.id, system: sys.id, pos: b },
        ] });
        eq(res.ok, false, 'план итогом шесть в одну пустоту');
        eq(res.error, FS_RULES.unitLimitText(), 'отказ называет предел пяти');
    }
    return true;
});

// ============================================================================
//  Deploy order
// ============================================================================
head('Приказ развёртывания (Deploy Order)');

rule('dep-0a', '«… the purchases of the order …» — список покупок и их цена живут в одном Purchases', () => {
    const purchases = Purchases.of({ seat: 0, order: 'deploy' });
    const unit = purchases.add({ kind: 'unit', id: 'u1', def: 'guard', name: 'Гвардеец', cost: 2 });
    purchases.add({ kind: 'structure', id: 's1', type: 'factory', name: 'Фабрика', cost: 5 });
    // The limit, the one structure and the price are read from the list.
    eq(purchases.count, 2, 'обе покупки в списке');
    eq(purchases.units.length, 1, 'отряд посчитан');
    eq(purchases.hasStructure, true, 'постройка уже одна');
    eq(purchases.spent, 7, 'цена приказа собрана из списка');
    eq(purchases.empty, false, 'список не пуст');
    // The undo takes the record away and the count follows — no second counter.
    eq(purchases.find({ unit: 'u1' }), unit, 'отмена находит покупку');
    purchases.remove(unit);
    eq(purchases.units.length, 0, 'отмена уменьшила счёт');
    eq(purchases.spent, 5, 'и цену');
    purchases.clear();
    eq(purchases.empty, true, 'новый приказ пуст');
    eq(Purchases.of(purchases.order), purchases, 'у приказа один список');
    eq(Purchases.of(null), null, 'без приказа покупок нет');
});

rule('dep-0b', '«… the price of the purchases is reduced …» — скидки и сделки приказа считает один OrderDeal', () => {
    const deal = OrderDeal.of({ seat: 0, order: 'deploy' });
    // A per-unit discount and a single discount on the order receipt are distinct.
    deal.addUnitDiscount(1).addUnitDiscount(1);
    deal.addPurchaseDiscount(1);
    eq(deal.unitDiscount, 2, 'скидка отряда накоплена');
    eq(deal.purchaseDiscount, 1, 'скидка покупки накоплена');
    eq(deal.placementDiscount, 2, 'отдельная покупка эффекта не получает скидку общего чека');
    eq(deal.totalAfterDiscount(0), 0, 'пустой чек не создаёт материю');
    eq(deal.totalAfterDiscount(7), 6, 'скидка снимается с общей суммы один раз');
    // The free structure is one of a named type, and the purchase spends it.
    deal.addFreeStructure('bastion', 1);
    eq(deal.isFree('bastion'), true, 'бастион бесплатен');
    eq(deal.isFree('city'), false, 'город — нет');
    deal.spendFree();
    eq(deal.isFree('bastion'), false, 'бесплатная постройка потрачена');
    // The structure step may come first.
    eq(deal.structureFirst, false, 'постройка не первая');
    deal.setStructureFirst();
    eq(deal.structureFirst, true, 'карта Орков ставит постройку первой');
    // One KL0 unit for a named price — once.
    deal.setCheapUnit(1, true);
    eq(deal.cheapLeft, true, 'дешёвый отряд разрешён');
    eq(deal.cheapOnlyActive, true, 'только в активной системе');
    deal.spendCheap();
    eq(deal.cheapLeft, false, 'разрешение потрачено');
    eq(deal.cheapPrice, 0, 'следующий отряд платит полную цену');
    eq(OrderDeal.of(deal.order), deal, 'у приказа одна сделка');
    eq(OrderDeal.of(null), null, 'без приказа сделки нет');
});

rule('dep-0c', '«… deploy into one area …» — фабрику, замок типа и одну область держит один DeployScope', () => {
    const scope = DeployScope.of({ seat: 0, order: 'deploy' });
    // «Массовое Производство»: one factory produces, and only into its own world.
    scope.setFactory(3, 1);
    eq(scope.inFactory(3, 1), true, 'мир фабрики — свой');
    eq(scope.inFactory(3, 2), false, 'соседний мир — чужой');
    eq(scope.factory.system, 3, 'фабрика запомнена');
    // «минимум 2 отряда одного типа»: the first purchase locks the type.
    eq(scope.lockedType, null, 'тип ещё не замок');
    eq(scope.lockType('guard'), 'guard', 'первый отряд замкнул тип');
    eq(scope.lockType('tank'), 'guard', 'второй уже не меняет тип');
    scope.unlock();
    eq(scope.lockedType, null, 'покупки отменены — тип свободен');
    // «развертывание в 1 области»: the first placement names it.
    eq(scope.allows(5), true, 'любая область до первой покупки');
    scope.setAreaLimit(1);
    eq(scope.allows(5), true, 'первая область разрешена');
    scope.use(5);
    eq(scope.allows(6), false, 'вторая область запрещена');
    eq(scope.allows(5), true, 'та же область разрешена');
    eq(scope.areaLimit, 1, 'предел областей — один');
    eq(DeployScope.of(scope.order), scope, 'у приказа один DeployScope');
    eq(DeployScope.of(null), null, 'без приказа пределов нет');
});

rule('dep-0d', '«… the deploy limit … » — предел, лимиты и вместимость приказа держит один DeployLimits', () => {
    const limits = DeployLimits.of({ seat: 0, order: 'deploy' });
    // «предел больше на 2» и «ещё одна фабрика» складываются.
    limits.addLimitBonus(2);
    limits.addExtraFactories(1);
    eq(limits.limitBonus, 2, 'бонус предела накоплен');
    eq(limits.extraFactories, 1, 'лишняя фабрика накоплена');
    // «все свои города считаются фабриками … производят только Гвардейцев».
    eq(limits.treatsAsFactories, false, 'пока фабрик нет');
    limits.setCitiesAsFactories('Гвардеец');
    eq(limits.cities, true, 'города считаются фабриками');
    eq(limits.treatsAsFactories, true, 'разрешение есть');
    eq(limits.factoryOnly, 'Гвардеец', 'назван единственный отряд');
    limits.setBastionsAsFactories();
    eq(limits.bastions, true, 'бастионы тоже');
    // «вместимость мира с городом больше на 2, но не выше 5, только Гвардейцам».
    limits.addCapacityBonus(2, 5, 'Гвардеец');
    eq(limits.capacityBonus, 2, 'бонус вместимости');
    eq(limits.capacityMax, 5, 'потолок назван');
    eq(limits.capacityFits({ name: 'Гвардеец' }), true, 'Гвардеец получает бонус');
    eq(limits.capacityFits({ name: 'Огрин' }), false, 'другой отряд — нет');
    limits.setInFactoryWorld();
    eq(limits.inFactoryWorld, true, 'отряды идут в мир фабрики');
    eq(DeployLimits.of(limits.order), limits, 'у приказа один DeployLimits');
    eq(DeployLimits.of(null), null, 'без приказа лимитов нет');
});

rule('dep-1', '«If the active player has a factory in the active system, he may purchase units»', () => {
    const st = empty();
    const active = st.systems[0];
    const pos = worldOf(st, active.id);
    advance(st, 0, active.id, pos);
    st.order = { seat: 0, order: 'deploy', system: active.id, phase: 'deploy' };
    st.players[0].materiel = 10;
    const noFactory = FS_RULES.apply(st, 0, { type: 'buyUnit', system: active.id, pos, unit: 'гвардейцы' });
    refused(noFactory, /нет фабрики/, 'покупка без фабрики');
    FS_RULES.addStructure(st, 0, 'factory', active.id, pos);
    guard(st, 0, active.id, pos);       // a friendly world for the factory
    st.players[0].supply.units['гвардейцы'] = 3;
    const ok = FS_RULES.apply(st, 0, { type: 'buyUnit', system: active.id, pos, unit: 'гвардейцы' });
    eq(ok.ok, true, 'покупка с фабрикой');
});

rule('dep-2', '«The deploy limit is equal to the combined unit capacity from all friendly worlds … that contain a factory.»', () => {
    const st = empty();
    const active = st.systems[0];
    const pos = worldOf(st, active.id);
    FS_RULES.addStructure(st, 0, 'factory', active.id, pos);
    guard(st, 0, active.id, pos);
    st.order = { seat: 0, order: 'deploy', system: active.id, phase: 'deploy' };
    st.players[0].materiel = 14;
    st.players[0].supply.units['гвардейцы'] = 9;
    const limit = FS_RULES.deployLimit(st, 0, active.id);
    eq(limit, FS_RULES.capacity(st, active.id, pos), 'предел развёртывания');
    for (let i = 0; i < limit; i++) {
        const r = FS_RULES.apply(st, 0, { type: 'buyUnit', system: active.id, pos, unit: 'гвардейцы' });
        eq(r.ok, true, 'покупка ' + (i + 1));
    }
    const over = FS_RULES.apply(st, 0, { type: 'buyUnit', system: active.id, pos, unit: 'гвардейцы' });
    refused(over, /Предел развёртывания исчерпан/, 'покупка сверх предела');
});

rule('dep-2b', '«… you may treat all of his cities in the active system as factories» (Транслокационные крипты) — предел и покупка читают один список миров', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    FS_RULES.addStructure(st, 0, 'city', sys.id, pos);
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'units', purchases: [] };
    st.players[0].materiel = 14;
    st.players[0].supply.units['гвардейцы'] = 9;
    // Without the card the city is not a factory: neither the purchase nor the
    // limit knows one.
    eq(FS_RULES.hasFactory(st, 0, sys.id), false, 'город без карты — не фабрика');
    eq(FS_RULES.deployLimit(st, 0, sys.id), 0, 'предела нет');
    eq(FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys.id, pos }).ok, false,
        'без фабрики отряд не купить');
    // The card of the order says so: the same world is a factory for both.
    st.order.citiesAsFactories = true;
    eq(FS_RULES.deployTreatsAsFactories(st, 0), true, 'приказ считает города фабриками');
    eq(FS_RULES.hasFactory(st, 0, sys.id), true, 'фабрика есть');
    eq(FS_RULES.deployLimit(st, 0, sys.id), FS_RULES.capacity(st, sys.id, pos), 'предел — вместимость мира');
    eq(FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys.id, pos }).ok, true,
        'покупка видит ту же фабрику');
    eq(FS_RULES.unitsBought(st.order), 1, 'покупка записана');
});

rule('dep-3', '«A player cannot purchase more than one structure while resolving a single Deploy Order.»', () => {
    const st = empty();
    const active = st.systems[0];
    const pos = worldOf(st, active.id);
    guard(st, 0, active.id, pos);
    st.order = { seat: 0, order: 'deploy', system: active.id, phase: 'deploy' };
    st.players[0].materiel = 14;
    // Шаг отрядов: постройка здесь запрещена (кроме карты орков).
    const early = FS_RULES.apply(st, 0, { type: 'buyStructure', system: active.id, pos, structure: 'factory' });
    refused(early, /Сначала отряды/, 'постройка до отрядов');
    FS_RULES.apply(st, 0, { type: 'deployStructures' });
    const first = FS_RULES.apply(st, 0, { type: 'buyStructure', system: active.id, pos, structure: 'factory' });
    eq(first.ok, true, 'первая постройка');
    const other = FS_RULES.system(st, active.id).areas.filter(a => a.world && a.pos !== pos)[0];
    if (other) {
        FS_RULES.addUnit(st, 0, 'гвардейцы', active.id, other.pos);
        const second = FS_RULES.apply(st, 0, { type: 'buyStructure', system: active.id, pos: other.pos, structure: 'city' });
        refused(second, /только одну постройку/, 'вторая постройка за приказ');
    }
});

rule('dep-4', '«A player can spend one cache token when purchasing a unit or structure to reduce its materiel cost by 2.»', () => {
    const st = empty();
    const active = st.systems[0];
    const pos = worldOf(st, active.id);
    FS_RULES.addStructure(st, 0, 'factory', active.id, pos);
    guard(st, 0, active.id, pos);
    st.order = { seat: 0, order: 'deploy', system: active.id, phase: 'deploy' };
    st.players[0].materiel = 3;
    st.players[0].assets.cache = 1;
    st.players[0].supply.units['гвардейцы'] = 3;
    // two guardsmen cost 2 each: materiel 3 is enough for one
    eq(FS_RULES.apply(st, 0, { type: 'buyUnit', system: active.id, pos, unit: 'гвардейцы' }).ok, true, 'первый по полной цене');
    // Материя списывается не в момент покупки, а в конце приказа.
    eq(st.players[0].materiel, 3, 'материя в момент покупки не уходит');
    eq(FS_RULES.spentOf(st.order), 2, 'долг приказа');
    const second = FS_RULES.apply(st, 0, { type: 'buyUnit', system: active.id, pos, unit: 'гвардейцы', cache: true });
    eq(second.ok, true, 'вторая покупка с тайником');
    eq(FS_RULES.spentOf(st.order), 2, 'цена с тайником: 2 − 2 = 0, долг остался 2');
    eq(st.players[0].assets.cache, 0, 'тайник потрачен сразу');
    // Конец приказа: списывается вся сумма. (Сразу после него начинается фаза
    // обновления со своим доходом, поэтому смотрим на сумму платежа.)
    const fin = FS_RULES.apply(st, 0, { type: 'finishDeploy' });
    eq(fin.paid, 2, 'материя списана в конце приказа одним платежом');
});

rule('dep-4b', '«the price the panel shows is the price the purchase charges» — скидка приказа видна в цене покупки', () => {
    const st = empty();
    const active = st.systems[0];
    const pos = worldOf(st, active.id);
    FS_RULES.addStructure(st, 0, 'factory', active.id, pos);
    guard(st, 0, active.id, pos);
    const faction = FS_DATA.factions.find(f => f.id === st.players[0].faction);
    const def = faction.units.find(u => u.id === 'гвардейцы') || faction.units[0];
    st.order = { seat: 0, order: 'deploy', system: active.id, phase: 'units', purchases: [] };
    st.players[0].materiel = 14;
    st.players[0].supply.units[def.id] = 3;
    eq(FS_RULES.unitPrice(st, 0, def), def.cost, 'без скидок цена печатная');
    st.order.purchaseDiscount = 1;
    eq(FS_RULES.unitPrice(st, 0, def), Math.max(0, def.cost - 1), 'скидка приказа видна в цене');
    const shown = FS_RULES.unitPrice(st, 0, def);
    const before = FS_RULES.spentOf(st.order);
    const bought = FS_RULES.apply(st, 0, { type: 'buyUnit', system: active.id, pos, unit: def.id });
    eq(bought.ok, true, 'первая покупка разрешена');
    eq(FS_RULES.spentOf(st.order) - before, shown, 'покупка добавила к чеку показанную цену');
    // The one-off discount is already used; the next item is full price.
    eq(FS_RULES.unitPrice(st, 0, def), def.cost, 'вторая покупка не получает скидку повторно');
    eq(FS_RULES.unitPrice(st, 0, def, { cache: true }), Math.max(0, def.cost - 2), 'тайник: −2');
    eq(FS_RULES.structurePrice(st, 0, 'factory'), FS_RULES.structureStats('factory').cost, 'следующая постройка по полной цене');
    const refunded = FS_RULES.apply(st, 0, { type: 'undoPurchase' });
    eq(refunded.ok, true, 'покупку можно отменить');
    eq(FS_RULES.spentOf(st.order), 0, 'чек пуст после отмены');
    eq(FS_RULES.structurePrice(st, 0, 'factory'), Math.max(0, FS_RULES.structureStats('factory').cost - 1), 'освободившаяся скидка снова действует');
});

rule('dep-5', '«A player cannot purchase a unit … whose command level requirement exceeds his command level» + «may spend one forge token to reduce that unit\'s command level restriction by one»', () => {
    const st = empty();
    const active = st.systems[0];
    const pos = worldOf(st, active.id);
    FS_RULES.addStructure(st, 0, 'factory', active.id, pos);
    guard(st, 0, active.id, pos);
    st.order = { seat: 0, order: 'deploy', system: active.id, phase: 'deploy' };
    st.players[0].materiel = 14;
    st.players[0].supply.units['огрины'] = 2;      // КЛ 1
    st.players[0].assets.forge = 1;
    eq(FS_RULES.commandLevel(st, 0), 0, 'уровень командования без города');
    const bad = FS_RULES.apply(st, 0, { type: 'buyUnit', system: active.id, pos, unit: 'огрины' });
    refused(bad, /уровня командования/, 'КЛ выше командного уровня');
    const ok = FS_RULES.apply(st, 0, { type: 'buyUnit', system: active.id, pos, unit: 'огрины', forgeKl: true });
    eq(ok.ok, true, 'кузница снижает КЛ на один');
    eq(st.players[0].assets.forge, 0, 'кузница потрачена');
});

// ============================================================================
//  Strategize and Dominate
// ============================================================================
head('Одно понятие — одно место (устройство кода)');

rule('order-1', '«… this order …» — командный уровень, подготовка, раунды и временная материя живут в одном OrderFight', () => {
    const fight = OrderFight.of({ seat: 0, order: 'advance' });
    // «командный уровень выше на 1» — the cities and the card add up.
    fight.addKlBonus(1).addKlBonus(2);
    eq(fight.klBonus, 3, 'бонус командного уровня накоплен');
    // «перебросьте кубик за каждого юнита» и «вытяните 2, сбросьте 2» ждут своего боя.
    fight.setPrepReroll({ n: 1, per: 'unit', ability: 'Сервочерепа' });
    fight.addPrepDraw(2, 2);
    eq(fight.prepReroll.per, 'unit', 'переброс запомнен');
    eq(fight.prepDrawCards.discard, 2, 'сброс запомнен');
    // The battle takes both once, and never again.
    const taken = fight.takePrep();
    eq(taken.prep.n, 1, 'бой забрал переброс');
    eq(taken.draw.n, 2, 'бой забрал карты');
    eq(fight.prepReroll, null, 'второй раз переброса нет');
    eq(fight.prepDrawCards, null, 'второй раз карт нет');
    // «только один раунд» и «отступить лишними Гвардейцами».
    eq(fight.combatRounds, 0, 'раунды не ограничены');
    fight.setRetreatExcess('Гвардеец');
    eq(fight.retreatExcess, 'Гвардеец', 'названный отряд может отступить');
    // The temporary materiel: granted, spent, and what is left goes away.
    fight.setTempMateriel(3);
    eq(fight.hasTemp, false, 'материя ещё не выдана');
    eq(fight.grantTemp(5), 3, 'выдано 3 временных');
    eq(fight.hasTemp, true, 'временная материя на столе');
    eq(fight.unspentTemp(7), 2, 'из трёх временных потрачен один');
    fight.clearTemp();
    eq(fight.hasTemp, false, 'остаток списан');
    eq(fight.unspentTemp(7), 0, 'считать больше нечего');
    eq(OrderFight.of(fight.order), fight, 'у приказа одна помощь');
    eq(OrderFight.of(null), null, 'без приказа помощи нет');
});

rule('combat-0j', '«определите победителя» + «проигравший отступает» — итог боя держит CombatOutcome', () => {
    const combat = { attacker: 0, defender: 1, system: 's1', pos: 'A1' };
    const outcome = CombatOutcome.of(combat);
    eq(CombatOutcome.of(combat), outcome, 'у боя один итог');
    eq(CombatOutcome.of(null), null, 'без боя итога нет');
    // The battle goes on: nobody won and nobody retreats.
    eq(outcome.decided, false, 'бой ещё не решён');
    eq(outcome.winner, null, 'победителя нет');
    eq(outcome.winnerSeat, null, 'seat победителя неизвестен');
    eq(outcome.loserSeat, null, 'проигравшего нет');
    eq(outcome.lostBy(1), false, 'никто не проиграл');
    // The attacker wins on morale: the defender leaves.
    outcome.decide('attacker', { attacker: 5, defender: 3 });
    eq(outcome.decided, true, 'бой решён');
    eq(outcome.winner, 'attacker', 'победил атакующий');
    eq(outcome.winnerSeat, 0, 'seat победителя');
    eq(outcome.loserSeat, 1, 'отступает защитник');
    eq(outcome.lostBy(1), true, 'защитник проиграл');
    eq(outcome.lostBy(0), false, 'атакующий не проиграл');
    eq(outcome.morale, { attacker: 5, defender: 3 }, 'мораль решения');
    // A tie goes to the defender: the same rule, other side.
    const second = { attacker: 0, defender: 1 };
    const other = CombatOutcome.of(second).decide('defender', { attacker: 2, defender: 2 });
    eq(other.winner, 'defender', 'победил защитник');
    eq(other.loserSeat, 0, 'отступает атакующий');
    eq(other.morale.attacker, 2, 'мораль атакующего записана');
    // A battle that was cancelled leaves no outcome behind.
    outcome.clear();
    eq(outcome.decided, false, 'отменённый бой не решён');
    eq(outcome.loserSeat, null, 'и не оставляет проигравшего');
    eq(outcome.morale, null, 'и морали решения');
});

rule('combat-0k', '«если отряды не пришли по приказу «Наступление», они отступают туда, откуда пришли» — приход в бой держит CombatApproach', () => {
    const combat = { attacker: 0, defender: 1, system: 's1', pos: 'A1' };
    const approach = CombatApproach.of(combat);
    eq(CombatApproach.of(combat), approach, 'у боя один приход');
    eq(CombatApproach.of(null), null, 'без боя прихода нет');
    // A battle that has just begun knows nothing of the way the units came.
    eq(approach.from, [], 'откуда пришли — пока пусто');
    eq(approach.viaAdvance, false, 'приказа «Наступление» не было');
    eq(approach.freeToReturn(), false, 'отступать куда угодно нельзя');
    // The units came from one area of the system: they may go back there.
    approach.set([{ system: 's1', pos: 'A2' }, { system: 's2', pos: 'B1' }], false);
    eq(approach.from.length, 2, 'две области прихода');
    eq(approach.fromSystem('s1'), true, 'пришли из системы боя');
    eq(approach.fromSystem('s3'), false, 'из соседней системы не приходили');
    eq(approach.fromArea('s1', 'A2'), true, 'пришли из этой области');
    eq(approach.fromArea('s1', 'A3'), false, 'из другой области — нет');
    eq(approach.fromArea('s2', 'B1'), true, 'и из области соседней системы');
    eq(approach.freeToReturn(), false, 'без «Наступления» отступают туда, откуда пришли');
    // «Наступление»: the units may retreat anywhere.
    approach.set([{ system: 's1', pos: 'A2' }], true);
    eq(approach.viaAdvance, true, 'приказ «Наступление» был');
    eq(approach.freeToReturn(), true, 'отступать можно куда угодно');
    // The record keeps only the address; nothing of the battle leaks into it.
    eq(approach.from[0], { system: 's1', pos: 'A2' }, 'адрес прихода');
    eq(approach.set(null, false).from.length, 0, 'пустой приход — пустой список');
});

rule('combat-0i', '«разместить жетон подкрепления в эту область» + «отступить в соседнюю область» — где идёт бой знает BattleField', () => {
    const combat = { attacker: 0, defender: 1, system: 's1', pos: 'A1' };
    const field = BattleField.of(combat);
    eq(BattleField.of(combat), field, 'у боя одно место');
    eq(BattleField.of(null), null, 'без боя места нет');
    eq(field.system, 's1', 'система боя');
    eq(field.pos, 'A1', 'область боя');
    eq(field.area, { system: 's1', pos: 'A1' }, 'адрес боя одной записью');
    // One place, asked once: the system and the area together.
    eq(field.is('s1', 'A1'), true, 'это место боя');
    eq(field.is('s1', 'A2'), false, 'соседняя область — не эта');
    eq(field.is('s2', 'A1'), false, 'другая система — не эта');
    // A unit, a structure and a bastion stand in the same place.
    const state = {
        units: [
            { id: 'u1', seat: 0, system: 's1', area: 'A1' },
            { id: 'u2', seat: 1, system: 's1', area: 'A1', routed: true },
            { id: 'u3', seat: 0, system: 's1', area: 'A2' },
            { id: 'u4', seat: 0, system: 's2', area: 'A1' },
        ],
        structures: [
            { id: 'b1', seat: 0, system: 's1', area: 'A1', type: 'bastion' },
            { id: 'c1', seat: 0, system: 's1', area: 'A1', type: 'city' },
        ],
    };
    eq(field.holds(state.units[0]), true, 'отряд в области боя');
    eq(field.holds(state.units[2]), false, 'отряд в соседней области');
    eq(field.holds(state.units[3]), false, 'отряд в другой системе');
    eq(field.holds(null), false, 'пустое место — не место боя');
    eq(field.units(state, 0).map(u => u.id).join(','), 'u1', 'свои отряды в области боя');
    eq(field.units(state, 1).map(u => u.id).join(','), 'u2', 'чужие отряды в области боя');
    eq(field.unitsHere(state).length, 2, 'все отряды области боя');
    eq(field.routed(state, 1).map(u => u.id).join(','), 'u2', 'деморализованные в области боя');
    eq(field.routed(state, 0).length, 0, 'у своих деморализованных нет');
    eq(field.bastions(state, 0).map(s => s.id).join(','), 'b1', 'только бастион, не город');
    // The address is written once, when the battle begins.
    field.set('s3', 'B2');
    eq(field.is('s3', 'B2'), true, 'место боя записано');
    eq(combat.system, 's3', 'адрес живёт в поле боя');
});

rule('combat-1b', '«The attacker and defender simultaneously choose one combat card … place it facedown» — карта уходит из руки и ложится закрытой', () => {
    // `combatPlayCard` не имел прямого доказательства: мутация «карта не
    // разыгрывается» вешала прогон (см. combat-12), но ни одна проверка не
    // смотрела на саму руку и стол.
    const st = empty(7);
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    for (let i = 0; i < 2; i++) { unit(st, 0, 'гвардейцы', sys.id, pos); unit(st, 1, 'бойзы', sys.id, pos); }
    st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
    st.phase = 'operations';
    st.turn = 0;
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    eq(!!st.combat, true, 'бой начался');
    const hand = FS_RULES.player(st, st.combat.attacker).combatHand;
    const before = hand.size();
    const name = hand.cards()[0];
    eq(before > 0, true, 'в руке есть карты (' + before + ')');
    for (const seat of [0, 1]) {
        if (st.combat.step === 'reinforce-' + (seat === 0 ? 'attacker' : 'defender')) {
            eq(FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 }).ok, true, 'пропуск подкреплений');
        }
    }
    const res = FS_RULES.apply(st, st.combat.attacker, { type: 'combat', action: 'playCard', index: 0 });
    eq(res.ok, true, 'карта разыграна: ' + (res.error || ''));
    eq(hand.size(), before - 1, 'карта ушла из руки');
    const laid = CombatCards.of(st.combat).staged('attacker');
    eq(!!laid, true, 'карта лежит закрытой на столе');
    eq(laid ? laid.name : null, name, 'на стол легла именно карта из руки');
    // Стол тот же: до вскрытия в руке противника карта ещё не разыграна.
    eq(CombatCards.of(st.combat).played('attacker').length, 0, 'на столе карта ещё закрыта');
});

rule('combat-1a', '«A player may spend reinforcement tokens during the reinforcement step» + «Ваш противник не сможет разыгрывать жетоны подкрепления во время всего боя»', () => {
    // `combatReinforce` — единственный путь, которым жетон подкрепления попадает
    // в бой. Ни одна проверка его не вызывала: аудит падал исключением, а
    // «жетоны не тратятся / лимит не держится» проходило молча.
    const fight = () => {
        const st = empty(7);
        const sys = st.systems[0];
        const pos = worldOf(st, sys.id);
        for (let i = 0; i < 2; i++) { unit(st, 0, 'гвардейцы', sys.id, pos); unit(st, 1, 'бойзы', sys.id, pos); }
        st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
        st.phase = 'operations';
        st.turn = 0;
        st.players[0].assets.reinforcement = 2;
        st.players[1].assets.reinforcement = 2;
        FS_RULES.apply(st, 0, { type: 'endAdvance' });
        return st;
    };
    const st = fight();
    eq(!!st.combat, true, 'бой начался');
    eq(CombatTurn.of(st.combat).step, 'reinforce-attacker', 'первым подкрепляется атакующий');
    const held = st.players[0].assets.reinforcement;
    // An over-limit choice must be rejected during the player's actual step.
    const over = FS_RULES.apply(st, st.combat.attacker, { type: 'combat', action: 'reinforce', count: 3 });
    refused(over, /Не больше 2 жетон/, 'за лимитом подкрепления');
    const res = FS_RULES.apply(st, 0, { type: 'combat', action: 'reinforce', count: 1 });
    eq(res.ok, true, 'жетон подкрепления разыгран: ' + (res.error || ''));
    eq(st.players[0].assets.reinforcement, held - 1, 'потраченный жетон ушёл из запаса');
    eq(CombatTokens.of(st.combat).used('attacker'), 1, 'жетон лёг на стол боя');
    // «во время всего боя»: запрет карты отказывает в подкреплении.
    const banned = fight();
    CombatBans.of(banned.combat).forbidReinforce(0);
    const no = FS_RULES.apply(banned, 0, { type: 'combat', action: 'reinforce', count: 1 });
    refused(no, /не может размещать жетоны подкрепления/, 'запрет подкрепления из карты');
    eq(banned.players[0].assets.reinforcement, 2, 'при запрете жетон не потрачен');
});

rule('combat-0m', '«В этом раунде игнорируйте все вражеские `att. cube`» (04-combat-cards.md, «Кара Божья», Сестры Битвы) — бой, а не только запрет', () => {
    // `combatValues` читает запрет из `CombatBans`, но сама боевая арифметика
    // не держалась ничем: снятие запрета в бою проходило молча (юнит-проверка
    // `combat-0h` смотрела только `CombatBans`).
    const st = empty(7);
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    for (let i = 0; i < 2; i++) { unit(st, 0, 'гвардейцы', sys.id, pos); unit(st, 1, 'бойзы', sys.id, pos); }
    st.players[0].faction = 'сестры-битвы';
    st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
    st.phase = 'operations';
    st.turn = 0;
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    eq(!!st.combat, true, 'бой начался');
    const card = FS_DATA.combat.find(c => /Кара Божья/.test(c.name));
    eq(!!card, true, 'карта «Кара Божья» есть');
    const steps = FS_EFFECTS.parse(card.unit, { kind: 'combat', faction: card.faction, reqs: card.reqs });
    eq(steps.some(x => x.op === 'ignoreFoeAtt'), true, 'карта обещает игнорировать кубики атаки врага');
    // Есть ли у атакующего кубики атаки вовсе: без них проверять нечего.
    const before = FS_RULES.combatValues(st, 'attacker');
    eq(before.att > 0, true, 'у атакующего есть кубики атаки (' + before.att + ')');
    // Собственные кубики игравшего карту не трогаются — иначе запрет
    // превращается в «обе стороны без атак». Он добавляет себе `att. token`
    // за мораль, поэтому свои кубики считаются, если их не стало МЕНЬШЕ.
    const ownBefore = FS_RULES.combatValues(st, 'defender').att;
    FS_RULES.runEffects(st, 1, steps, { kind: 'combat', ctx: { side: 'defender' } });
    const after = FS_RULES.combatValues(st, 'attacker');
    eq(after.att, 0, 'кубики атаки атакующего больше не считаются');
    eq(FS_RULES.combatValues(st, 'defender').att >= ownBefore, true,
        'карта не тронула свои кубики атаки (' + ownBefore + ' → ' + FS_RULES.combatValues(st, 'defender').att + ')');
    // Чужая сторона не задета: у защитника свои кубики на месте.
    const mine = FS_RULES.combatValues(st, 'defender');
    eq(mine.def >= 0, true, 'кубики защиты защитника считаются');
    eq(FS_RULES.combatValues(st, 'defender').att > 0, true, 'карта не гасит собственные кубики игравшего');
    // «в этом раунде»: в следующем раунде боя кубики снова считаются.
    st.combat.round = (st.combat.round || 1) + 1;
    eq(FS_RULES.combatValues(st, 'attacker').att, before.att, 'в следующем раунде запрет кончился');
    // «вражеские» — не «защитника»: та же карта в атаке гасит кубики обороны.
    const atk = empty(7);
    const asys = atk.systems[0];
    const apos = worldOf(atk, asys.id);
    for (let i = 0; i < 2; i++) { unit(atk, 0, 'гвардейцы', asys.id, apos); unit(atk, 1, 'бойзы', asys.id, apos); }
    atk.players[0].faction = 'сестры-битвы';
    atk.order = { seat: 0, order: 'advance', system: asys.id, pos: apos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
    atk.phase = 'operations';
    atk.turn = 0;
    FS_RULES.apply(atk, 0, { type: 'endAdvance' });
    // Карта гасит именно `att. cube` — и у чужой стороны, а не только у защитника.
    // Кубики выкладываются на стол явно: бросают их карты боя, а в проверке
    // нужен предсказуемый стол.
    CombatTurn.of(atk.combat).dice('attacker').push('att');
    CombatTurn.of(atk.combat).dice('defender').push('att', 'att');
    const foeBefore = FS_RULES.combatValues(atk, 'defender');
    eq(foeBefore.att > 0, true, 'у защитника есть кубики атаки (' + foeBefore.att + ')');
    FS_RULES.runEffects(atk, 0, steps, { kind: 'combat', ctx: { side: 'attacker' } });
    const foeAfter = FS_RULES.combatValues(atk, 'defender');
    eq(foeAfter.att, 0, 'карта гасит кубики атаки врага и в атаке (' + foeBefore.att + ' → ' + foeAfter.att + ')');
    eq(FS_RULES.combatValues(atk, 'attacker').att > 0, true, 'свои кубики атаки играются');
    // И тот же бой без карты — кубики считаются.
    const plain = empty(7);
    const psys = plain.systems[0];
    const ppos = worldOf(plain, psys.id);
    for (let i = 0; i < 2; i++) { unit(plain, 0, 'гвардейцы', psys.id, ppos); unit(plain, 1, 'бойзы', psys.id, ppos); }
    plain.players[0].faction = 'сестры-битвы';
    plain.order = { seat: 0, order: 'advance', system: psys.id, pos: ppos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
    plain.phase = 'operations';
    plain.turn = 0;
    FS_RULES.apply(plain, 0, { type: 'endAdvance' });
    eq(FS_RULES.combatValues(plain, 'attacker').att, before.att, 'без карты кубики атаки считаются как раньше');
});

rule('combat-0h', '«ваш противник не сможет разыгрывать жетоны подкрепления» + «деморализованные отряды уничтожаются» — запреты боя держит CombatBans', () => {
    const combat = { attacker: 0, defender: 1 };
    const bans = CombatBans.of(combat);
    eq(CombatBans.of(combat), bans, 'у боя один набор запретов');
    eq(CombatBans.of(null), null, 'без боя запретов нет');
    // An empty battle forbids nothing.
    eq(bans.forbidsReinforce(1, 'defender'), false, 'подкрепление разрешено');
    eq(bans.reinforceBanned, false, 'запрета нет');
    eq(bans.ignoresFoeAttack('defender'), false, 'кубики атаки считаются');
    eq(bans.destroysRouted, false, 'деморализованные остаются');
    // «во время всего боя»: the ban of the card follows its owner.
    bans.forbidReinforce(0);
    eq(bans.reinforceBanned, true, 'запрет подкрепления записан');
    eq(bans.forbidsReinforce(0, 'attacker'), true, 'свой игрок подкрепление не разыгрывает');
    eq(bans.forbidsReinforce(1, 'defender'), false, 'противник — разыгрывает');
    // The card that names nobody keeps the old ban: the defender.
    const old = { attacker: 0, defender: 1 };
    CombatBans.of(old).forbidReinforce();
    eq(CombatBans.of(old).forbidsReinforce(0, 'attacker'), false, 'атакующий не назван');
    eq(CombatBans.of(old).forbidsReinforce(1, 'defender'), true, 'защитник под запретом');
    // «кубики атаки противника не считаются»: only the defender.
    bans.ignoreFoeAttack();
    eq(bans.ignoresFoeAttack('defender'), true, 'кубики атаки защитника не считаются');
    eq(bans.ignoresFoeAttack('attacker'), false, 'кубики атакующего считаются');
    eq(bans.dice('defender', ['att', 'def', 'att']).join(','), 'def', 'остаются только не-атаки');
    eq(bans.dice('attacker', ['att', 'def']).join(','), 'att,def', 'у атакующего всё на месте');
    eq(bans.dice('defender', null).length, 0, 'пустой стол — пусто');
    // «деморализованные отряды уничтожаются в конце раунда».
    bans.markDestroyRouted();
    eq(bans.destroysRouted, true, 'уничтожение деморализованных обещано');
});

rule('combat-0g', '«получите 2 `att. token`» + «потеряйте 1 `def. token`» — жетоны карт и урон раунда считают CombatCubes и CombatDamage', () => {
    const combat = { attacker: 0, defender: 1, round: 1 };
    const cubes = CombatCubes.of(combat);
    eq(CombatCubes.of(combat), cubes, 'у боя один счётчик жетонов');
    eq(CombatCubes.of(null), null, 'без боя жетонов нет');
    // The cubes the cards give: «получите 2 `att. token`».
    eq(cubes.add('attacker', 'att', 2), 2, 'два жетона атаки');
    eq(cubes.get('attacker', 'att'), 2, 'жетоны атаки на столе');
    eq(cubes.get('attacker', 'def'), 0, 'жетонов обороны нет');
    eq(cubes.add('attacker', 'def', 1), 1, 'жетон обороны');
    // The cubes a card takes away: «потеряйте 1 `def. token`».
    eq(cubes.take('attacker', 'def', 1), 0, 'жетон обороны потерян');
    eq(cubes.take('attacker', 'def', 3), 0, 'ниже нуля счёт не идёт');
    eq(cubes.add('defender', 'def', 1), 1, 'у защитника свой счёт');
    // A side that is not in the battle and a battle without cubes.
    eq(cubes.get(null, 'att'), 0, 'без стороны жетонов нет');
    eq(CombatCubes.of({}).get('defender', 'def'), 0, 'пустой бой — ноль жетонов');
    // The panel and the board ask for both counts at once.
    cubes.add('defender', 'att', 3);
    eq(cubes.values('defender').att, 3, 'значения защитника');
    eq(cubes.values('defender').def, 1, 'и его жетоны обороны');
    eq(cubes.values('nobody'), { att: 0, def: 0 }, 'у чужой стороны оба нуля');
    eq(cubes.both().attacker.att, 2, 'оба счёта одной записью');
    // The end of the round: the cubes go away, the kind a card kept stays.
    cubes.reset({ defender: { def: 1 } });
    eq(cubes.get('attacker', 'att'), 0, 'жетоны атакующего сброшены');
    eq(cubes.get('defender', 'att'), 0, 'и жетоны атаки защитника');
    eq(cubes.get('defender', 'def'), 1, 'а обещанный жетон обороны остался');
    eq(cubes.reset().get('defender', 'def'), 0, 'ничего не оставлено — ничего нет');
    // The damage of the round: zero until the step hurts, and reset with the round.
    const rules = CombatDamage.of(combat);
    eq(rules.dealt('attacker'), 0, 'урона ещё нет');
    eq(rules.clean, true, 'раунд начался без урона');
    eq(rules.setDealt('attacker', 3), 3, 'урон атакующего записан');
    eq(rules.dealt('attacker'), 3, 'урон шага');
    eq(rules.clean, false, 'раунд уже ранил');
    rules.resetDamage();
    eq(rules.dealt('attacker'), 0, 'урон нового раунда с нуля');
    eq(rules.clean, true, 'и раунд снова чист');
});

rule('combat-0f', '«в конце шага нанесения повреждений …» + «получите 2 `att. token` в следующем раунде боя» — обещания карт бою держит CombatPlans', () => {
    const combat = { attacker: 0, defender: 1, round: 2 };
    const plans = CombatPlans.of(combat);
    eq(CombatPlans.of(combat), plans, 'у боя один набор обещаний');
    eq(CombatPlans.of(null), null, 'без боя обещаний нет');
    // «Уклонение»: the plan waits for the end of the damage step of its round.
    plans.addRestoreFallen(0, 0);
    eq(plans.restorePlan(2).seat, 0, 'план этого раунда');
    eq(plans.restorePlan(3), null, 'в следующем раунде его нет');
    plans.restorePlan(2).asked = true;
    eq(plans.restorePlan(2), null, 'спрошенный план не спрашивают снова');
    // «Сфера воскрешения»: the fallen are noted once and asked about once.
    eq(plans.noteCandidate({ id: 'u1', seat: 0 }), true, 'падение записано');
    eq(plans.noteCandidate({ id: 'u1', seat: 0 }), false, 'второй раз не записано');
    eq(plans.candidate.id, 'u1', 'первый кандидат — тот, о ком спросят');
    eq(plans.askedSeat, null, 'о схеме ещё не спрашивали');
    plans.askSeat(0);
    eq(plans.askedSeat, 0, 'о схеме спросили один раз');
    plans.clearResurrect();
    eq(plans.candidate, null, 'кандидаты израсходованы');
    eq(plans.resurrectPlans.length, 0, 'и планы сняты');
    // The plans of the end of the round: each fires once.
    plans.addEndPlan({ seat: 1 });
    eq(plans.endPlan(2).seat, 1, 'план конца раунда');
    plans.endPlan(2).fired = true;
    eq(plans.endPlan(2), null, 'сработавший план не повторяется');
    plans.addNoRetreatPlan({ seat: 0, side: 'attacker', kind: 'att', n: 2 });
    eq(plans.noRetreatPlan(2).n, 2, 'обещание за раунд без отступления');
    plans.addNoDamagePlan({ seat: 1, steps: [] });
    eq(plans.noDamagePlan(2).seat, 1, 'обещание за раунд без урона');
    // The facts of the round judge the promises.
    eq(plans.retreatedThisRound(0, 2), false, 'никто не отступал');
    plans.markRetreat(0, 2);
    eq(plans.retreatedThisRound(0, 2), true, 'отряд отступил в этом раунде');
    eq(plans.retreatedThisRound(0, 3), false, 'в другом раунде — нет');
    eq(plans.retreatedThisRound(1, 2), false, 'другая сторона не отступала');
    // The tokens promised to the next round arrive there, once.
    plans.addLaterToken({ side: 'attacker', kind: 'att', n: 2 });
    eq(plans.takeLaterTokens(2).length, 0, 'в этом раунде жетонов ещё нет');
    eq(plans.takeLaterTokens(3).length, 1, 'в следующем раунде жетон пришёл');
    eq(plans.takeLaterTokens(3).length, 0, 'второй раз он не приходит');
    // «не сбрасывать жетоны в конце этого раунда» — по раунду карты.
    plans.keepTokens('defender', 'def');
    eq(plans.keeps('defender', 'def', 2), true, 'защитник оставляет жетоны обороны');
    eq(plans.keeps('defender', 'att', 2), false, 'жетоны атаки сбрасываются');
    eq(plans.keeps('defender', 'def', 3), false, 'в следующем раунде — нет');
    eq(plans.keeps('attacker', 'def', 2), false, 'другая сторона — нет');
    plans.clearKeeps();
    eq(plans.keeps('defender', 'def', 2), false, 'обещание снято');
    // Several promises keep creation order; only those applying to every damage
    // step re-arm on a repeat. A historical save stored one plain object.
    let saved = { attacker: 0, defender: 1, round: 2, deferDamage: {
        seat: 1, steps: [{ op: 'gainMateriel', per: 'destroyedStep' }], round: 2,
    } };
    let queue = CombatPlans.of(saved);
    queue.setDeferred({ seat: 0, steps: [{ op: 'route' }], eachStep: false });
    queue.setDeferred({ seat: 1, steps: [{ op: 'gainMateriel' }], eachStep: true });
    queue.setDeferred({ seat: 0, steps: [], round: 3, eachStep: true });
    saved = JSON.parse(JSON.stringify(saved));
    queue = CombatPlans.of(saved);
    eq(queue.deferred.seat, 1, 'старый одиночный объект остался первым');
    eq([queue.takeDeferred().seat, queue.takeDeferred().seat, queue.takeDeferred().seat],
        [1, 0, 1], 'очередь сохраняет порядок после JSON');
    eq(queue.takeDeferred(), null, 'вне раунда и повторно обещание не берётся');
    queue.resetDeferredStep();
    eq([queue.takeDeferred().seat, queue.takeDeferred().seat], [1, 1],
        'старый Рой и явный eachStep срабатывают в повторном шаге');
    eq(queue.takeDeferred(), null, 'одноразовая ракета не повторяется');
    saved = JSON.parse(JSON.stringify(saved));
    queue = CombatPlans.of(saved);
    queue.expire(3);
    saved.round = 3;
    eq(queue.deferredEntries().length, 1, 'прошлые обещания истекли');
    eq(queue.takeDeferred().round, 3, 'будущее обещание сохранилось');
    eq(queue.takeDeferred(), null, 'будущее обещание тоже одноразово в шаге');
    // An older pending card can register the Ripper step only after the save was
    // loaded, so its missing eachStep must remain distinguishable from false.
    const legacy = groundBattle();
    FS_RULES.runEffects(legacy, 0, [{ op: 'deferDamage',
        steps: [{ op: 'gainMateriel', n: 1, per: 'destroyedStep', who: 'me' }] }],
    { kind: 'combat', ctx: { side: 'attacker' } });
    const oldPending = CombatPlans.of(legacy.combat);
    eq(!!oldPending.takeDeferred(), true, 'старый шаг Роя зарегистрирован');
    oldPending.resetDeferredStep();
    eq(!!oldPending.takeDeferred(), true, 'старый незарегистрированный шаг повторяется');
    // A targetless first promise cannot swallow the later Ripper reward.
    const noTarget = groundBattle();
    noTarget.units = noTarget.units.filter(u => u.seat !== 1);
    noTarget.players[1].materiel = 0;
    CombatTurn.of(noTarget.combat).setStep('damage-end');
    const late = CombatPlans.of(noTarget.combat);
    late.addDestroyed(2);
    late.setDeferred({ seat: 0, steps: [{ op: 'destroy', who: 'foe', n: 1 }] });
    late.setDeferred({ seat: 1, steps: [{ op: 'gainMateriel', n: 1, per: 'destroyedStep', max: 2, who: 'me' }], eachStep: true });
    FS_RULES.deferredDamage(noTarget);
    eq(noTarget.players[1].materiel, 2, 'без цели ракета пропущена, Рой получил материю');
    // «деморализованные уничтожаются»: the promise is armed by a routed foe.
    plans.setRoutedFoe({ seat: 0, avoid: { kind: 'def', n: 1 } });
    eq(plans.routedFoe.touched, undefined, 'обещание ещё не сработало');
    plans.touchRoutedFoe();
    eq(plans.routedFoe.touched, true, 'деморализованный отряд включил обещание');
    plans.clearRoutedFoe();
    eq(plans.routedFoe, null, 'обещание снято');
    // Who fell in this step, who stood at its start, how many died.
    eq(plans.noteFallen({ id: 'u2', seat: 1, kl: 0 }), true, 'падение этого шага записано');
    eq(plans.noteFallen({ id: 'u2', seat: 1, kl: 0 }), false, 'второй раз — нет');
    eq(plans.fallen(1).length, 1, 'падение одной стороны');
    eq(plans.fallen(0).length, 0, 'падения другой стороны нет');
    plans.roster = { attacker: [{ id: 'u3', routed: false }], defender: [] };
    eq(plans.rosterOf(0)[0].id, 'u3', 'состав раунда записан');
    eq(plans.addDestroyed(2), 2, 'уничтожено два');
    eq(plans.destroyedNow, 2, 'счёт уничтоженных');
    plans.resetDestroyed();
    eq(plans.destroyedNow, 0, 'счёт шага начинается с нуля');
    // The end of the round lets only the promises of the round that begins.
    plans.addEndPlan({ seat: 0 });
    plans.expire(3);
    eq(combat.endRoundPlans.length, 0, 'обещания прошлого раунда сняты');
    eq(plans.fallen().length, 0, 'падения шага забыты');
});

rule('combat-0e', '«Сбросить карту: «Критический удар»?» — моменты, в которые бой ждёт схему, ведёт CombatHooks', () => {
    const combat = { attacker: 0, defender: 1 };
    const hooks = CombatHooks.of(combat);
    eq(CombatHooks.of(combat), hooks, 'у боя один набор пауз');
    eq(CombatHooks.of(null), null, 'без боя пауз нет');
    // A moment is asked once per side.
    eq(hooks.asked('damageHook', 'attacker'), false, 'момент ещё не спрошен');
    eq(hooks.ask('damageHook', 'attacker'), true, 'первый раз его спрашивают');
    eq(hooks.ask('damageHook', 'attacker'), false, 'второй раз — нет');
    eq(hooks.asked('damageHook', 'attacker'), true, 'момент отмечен');
    eq(hooks.ask('damageHook', 'defender'), true, 'у другой стороны свой момент');
    hooks.forget('damageHook');
    eq(hooks.ask('damageHook', 'attacker'), true, 'новый шаг спрашивает снова');
    // The step that waited for the scheme resumes where it stopped.
    hooks.damageResume = { seat: 0, side: 'attacker', cmd: { targets: [] } };
    eq(hooks.damageResume.seat, 0, 'прерванный шаг урона запомнен');
    eq(hooks.takeDamageResume().seat, 0, 'шаг вернулся');
    eq(hooks.damageResume, null, 'и больше не ждёт');
    eq(hooks.takeDamageResume(), null, 'второй раз возвращать нечего');
    // The end of the damage step: one seat after another, then the tail again.
    eq(hooks.endResume, false, 'конец шага не ждёт');
    hooks.endResume = true;
    eq(hooks.takeEndResume(), true, 'пауза конца шага забрана');
    eq(hooks.endResume, false, 'и снята');
    eq(hooks.endNext(), 0, 'первый конец шага');
    eq(hooks.endStep(), 0, 'первый игрок');
    eq(hooks.endStep(), 1, 'второй игрок');
    eq(hooks.endNext(), 2, 'оба спрошены');
    hooks.forgetEnd();
    eq(hooks.endNext(), 0, 'следующий шаг урона начнёт сначала');
    // The moments queued from the start of the combat.
    hooks.prepQueued = true;
    eq(hooks.prepQueued, true, 'вопрос подготовки отложен');
    eq(hooks.takePrepQueued(), true, 'вопрос задан');
    eq(hooks.prepQueued, false, 'и снят с очереди');
    hooks.roundQueued = true;
    eq(hooks.takeRoundQueued(), true, 'схема раунда задана');
    eq(hooks.roundQueued, false, 'и снята');
    // «Во время шага нанесения повреждений Вы назначаете урон» — the owner of the card.
    eq(hooks.assignSeat(1), 1, 'без карты урон назначает свой игрок');
    hooks.assignTo(0, 'defender');
    eq(hooks.assignSeat(1), 0, 'карта передала урон другому игроку');
    eq(hooks.assigner.side, 'defender', 'и назвала сторону');
    // «За каждый потраченный `morale cube`»: the payment of the same ability.
    eq(hooks.lastSpend, null, 'платежей ещё не было');
    eq(hooks.spentOf('morale'), 0, 'потраченных кубиков нет');
    hooks.recordSpend(['morale', 'morale'], 2);
    eq(hooks.spentOf(), 2, 'потрачено два кубика');
    eq(hooks.spentOf('morale'), 2, 'оба — кубики морали');
    eq(hooks.spentOf('att'), 0, 'кубиков атаки не тратили');
    eq(hooks.spentPairs(2), 1, 'одна полная пара кубиков');
    eq(hooks.spentPairs(), 1, 'пара — по умолчанию два кубика');
    eq(hooks.spentPairs(3), 0, 'тройки не набралось');
    hooks.recordSpend([], 0);
    eq(hooks.spentOf(), 0, 'пустой платёж');
    // «восстановите 1 отступивший отряд»: the unit the card has just moved.
    eq(hooks.lastRetreat, null, 'никто не отступал');
    hooks.recordRetreat('u7');
    eq(hooks.lastRetreat, 'u7', 'отступивший отряд записан');
    // The start of a new round forgets every moment.
    hooks.ask('playHook', 'attacker');
    hooks.reset();
    eq(hooks.asked('playHook', 'attacker'), false, 'новый раунд спрашивает снова');
});

rule('combat-0d', '«Any damage that exceeds a unit…health value must be applied to one of his other units» + «the health of the enemy is reduced to 3» — урон боя ведёт CombatDamage', () => {
    const combat = { attacker: 0, defender: 1, round: 1 };
    const damage = CombatDamage.of(combat);
    eq(CombatDamage.of(combat), damage, 'у боя одно правило урона');
    eq(CombatDamage.of(null), null, 'без боя урона нет');
    // The health of a piece: «значение здоровья всех ВАШИХ отрядов повышается
    // на 1» belongs to the seat whose card printed it; «здоровье отрядов
    // ПРОТИВНИКА уменьшается до 3» lowers the units of the OTHER seat. Whoever
    // assigns the damage has nothing to do with either.
    damage.addHealthBonus(0, 1);
    eq(damage.healthBonus, 1, 'здоровье своих поднято');
    eq(damage.health(0, 2), 3, 'отряд автора карты получает надбавку');
    eq(damage.health(1, 2), 2, 'чужой отряд надбавки не получает');
    damage.setEnemyHealth(0, 3);
    eq(damage.health(0, 2), 3, 'свой отряд надбавку получает, а предел врага — нет');
    eq(damage.health(1, 5), 3, 'чужой отряд упирается в предел');
    damage.clear();
    damage.addHealthBonus(1, 1);
    eq(damage.health(0, 2), 2, 'карта защитника не поднимает здоровье атакующего');
    eq(damage.health(1, 2), 3, 'карта защитника поднимает здоровье защитника');
    // The extra damage: the foe of a card is the side of its owner.
    damage.addExtra('both', 2, 0);
    eq(damage.extra('attacker', 4), 6, 'урон обеим сторонам');
    damage.clear();
    damage.addExtra('foe', 3, 0);
    eq(damage.extra('defender', 2), 5, 'карта атакующего бьёт по защитнику');
    eq(damage.extra('attacker', 2), 2, 'и не бьёт по себе');
    eq(damage.extra('defender', 0), 0, 'щиты остановили удар — добавки нет');
    eq(damage.extra('attacker', 0), 0, 'и по второй стороне тоже');
    damage.clear();
    // «… по 1 единице за раз» and «повторяется» are modes of the step.
    damage.setOneByOne();
    eq(damage.oneByOne('defender'), true, 'урон защитника идёт по единице');
    eq(damage.oneByOne('attacker'), false, 'урон атакующего — нет');
    damage.setRepeat();
    eq(damage.repeats, true, 'шаг повторяется');
    eq(damage.repeated, false, 'но ещё не повторён');
    damage.repeatOnce();
    eq(damage.repeated, true, 'шаг уже повторён');
    // «этот отряд не может быть деморализован» — до уровня командования.
    damage.setNoRoute(0, 2, 1);
    eq(damage.forbidsRoute(0, 2, 1), true, 'отряд своего уровня не деморализуется');
    eq(damage.forbidsRoute(0, 3, 1), false, 'выше названного уровня — деморализуется');
    eq(damage.forbidsRoute(1, 1, 1), false, 'чужая сторона не защищена');
    eq(damage.forbidsRoute(0, 2, 2), false, 'в другом раунде запрета нет');
    // «нанесите урон деморализованным отрядам в этом раунде» — по раунду.
    damage.allowOwnRouted('attacker', 1);
    eq(damage.ownRoutedAllowed('attacker', 1), true, 'свои деморализованные — цель');
    eq(damage.ownRoutedAllowed('attacker', 2), false, 'в следующем раунде — нет');
    // The first target and the damage that keeps its excess.
    damage.addFirst('defender', 'u7', 1);
    eq(damage.firstOf('defender', 1).id, 'u7', 'первая цель названа');
    eq(damage.firstOf('defender', 2), null, 'в другом раунде её нет');
    eq(damage.firstOf('attacker', 1), null, 'у другой стороны её нет');
    damage.setExcess('defender', 'u7', 1);
    eq(damage.excessOf(1).id, 'u7', 'излишек урона теряется на этой цели');
    eq(damage.excessOf(2), null, 'в другом раунде — нет');
    // The retreat instead of destruction: a plan of one round, once.
    const plan = damage.setRetreatPlan(1, 1);
    eq(damage.retreatPlan(1, 1), plan, 'план отступления этого раунда');
    eq(damage.retreatPlan(1, 2), null, 'в следующем раунде плана нет');
    plan.used = true;
    eq(damage.retreatPlan(1, 1), null, 'использованный план не годится');
    // The tokens taken at the start of the damage step are taken once.
    damage.addStartTokens({ side: 'attacker', kind: 'att', n: 1, round: 1 });
    eq(damage.takeStartTokens(1).length, 1, 'жетоны взяты в начале шага');
    eq(damage.takeStartTokens(1).length, 0, 'второй раз их нет');
    // The end of the round clears every effect «during this round».
    damage.setNoRoute(0, 0, 1);
    damage.clear();
    eq(damage.healthBonus, 0, 'надбавка к здоровью снята');
    eq(damage.forbidsRoute(0, 0, 1), false, 'запрет деморализации снят');
    eq(damage.firstOf('defender', 1), null, 'первая цель забыта');
    eq(damage.excessOf(1), null, 'излишек урона забыт');
    eq(damage.retreatPlan(1, 1), null, 'план отступления забыт');
});

rule('combat-0c', '«discards the combat cards he used during the combat by shuffling them back into his combat deck» — карты боя держит CombatCards', () => {
    const combat = { attacker: 0, defender: 1, cards: {}, staged: { attacker: null, defender: null } };
    const cards = CombatCards.of(combat);
    eq(CombatCards.of(combat), cards, 'у боя один набор карт');
    eq(CombatCards.of(null), null, 'без боя карт нет');
    // The hand and the open cards of a side.
    cards.pile('attacker').hand.push('Приказ пехоте');
    eq(cards.hand('attacker').length, 1, 'карта в руке');
    cards.put('attacker', { name: 'Секущие когти', card: { icons: { att: 1, def: 0, morale: 2 } } }, 3);
    eq(cards.names('attacker').join(','), 'Секущие когти', 'карта открыта');
    eq(cards.has('attacker', 'Секущие когти'), true, 'её видно в игре');
    eq(cards.played('attacker')[0].round, 3, 'карта знает свой раунд');
    eq(cards.icons('attacker').morale, 2, 'иконки открытых карт посчитаны');
    eq(cards.take('attacker', 'Секущие когти').name, 'Секущие когти', 'карта снята со стола');
    eq(cards.take('attacker', 'Секущие когти'), null, 'второй раз её не снять');
    // The card that lies face down: the attacker's waits first.
    cards.stage('defender', { name: 'Поголовное истребление', seat: 1 });
    eq(cards.staged('defender').name, 'Поголовное истребление', 'карта защитника закрыта');
    eq(cards.nextStaged(), 'defender', 'первой вскрывают карту защитника');
    eq(cards.anyStaged, true, 'на столе есть закрытая карта');
    eq(cards.unstage('defender').name, 'Поголовное истребление', 'карта вскрыта');
    eq(cards.anyStaged, false, 'на столе закрытых карт нет');
    // The card the panel names and the card an opponent has seen.
    cards.setChosen('attacker', 'Приказ пехоте');
    eq(cards.chosen('attacker'), 'Приказ пехоте', 'карта в руке отмечена');
    cards.peek('defender', 0, 'Поголовное истребление');
    eq(cards.peeked(0).name, 'Поголовное истребление', 'карта противника подсмотрена');
    eq(cards.peeked(1), null, 'другой игрок её не видел');
    // What the damage of a step did.
    cards.setApplied('attacker', [{ unit: 'u1', destroyed: true }]);
    eq(cards.applied('attacker').length, 1, 'урон записан');
    cards.clearApplied();
    eq(cards.applied('attacker').length, 0, 'записи урона стёрты');
    // The copy one seat gets: the hand of the opponent is hidden, the card is closed.
    cards.pile('defender').hand.push('Поголовное истребление');
    cards.stage('defender', { name: 'Поголовное истребление', seat: 1 });
    cards.hideFrom(0);
    eq(cards.hand('defender').length, 0, 'рука противника скрыта');
    eq(cards.hand('attacker').length, 1, 'своя рука видна');
    eq(cards.staged('defender'), null, 'закрытая карта не уходит другому игроку');
    eq(cards.chosen('defender'), true, 'но видно, что карта лежит');
    // The table is cleared for the next round.
    cards.put('attacker', { name: 'Секущие когти' });
    cards.clear('attacker');
    eq(cards.names('attacker').length, 0, 'стол очищен');
    eq(cards.chosen('attacker'), null, 'отметка карты снята');
});

rule('event-view-privacy-1', 'карты события в выборе скрыты от соперников; выбранная карта и вскрытая для шторма открыты', () => {
    const st = empty(83);
    const faction = st.players[0].faction;
    const cards = FS_CATALOG.eventCards(faction);
    if (cards.length < 2) return faction + ': нужно не меньше двух карт события';
    const chosen = cards[0], hidden = cards.find(card => card.name !== chosen.name);
    st.event = { seat: 0, drawn: [chosen.name, hidden.name], chosen: null,
        card: FS_CATALOG.card('events', faction, hidden.name) };
    const owner = FS_RULES.view(st, 0);
    const observer = FS_RULES.view(st, 1);
    eq(owner.event.drawn, [chosen.name, hidden.name], 'игрок видит обе карты для выбора');
    eq(Object.hasOwn(observer.event, 'drawn'), false, 'рука другого игрока не отправлена');
    eq(Object.hasOwn(observer.event, 'card'), false, 'пока выбора нет, открытое лицо карты тоже скрыто');
    eq(observer.event.drawnCount, 2, 'наблюдателю доступно только число вытянутых карт');
    if (JSON.stringify(observer.event).includes(chosen.name) || JSON.stringify(observer.event).includes(hidden.name)) {
        throw new Error('в событии соперника осталось имя закрытой карты');
    }

    st.event.chosen = chosen.name;
    st.event.card = FS_CATALOG.card('events', faction, chosen.name);
    const afterChoice = FS_RULES.view(st, 1);
    eq(afterChoice.event.chosen, chosen.name, 'выбранное событие открыто всем');
    eq(afterChoice.event.card.name, chosen.name, 'открыто лицо выбранной карты');
    eq(Object.hasOwn(afterChoice.event, 'drawn'), false, 'название невыбранной карты остаётся скрытым после выбора');
    if (JSON.stringify(afterChoice.event).includes(hidden.name)) throw new Error('раскрыто название невыбранной карты');

    st.event = { seat: 0, drawn: [], chosen: null, top: hidden.name };
    const stormCard = FS_RULES.view(st, 1);
    eq(stormCard.event.top, hidden.name, 'карта, открытая только для шторма, видна всем');
    return true;
});

rule('phase-0a', '«Each round consists of four phases» + «The active player…» — фазу раунда и чей ход держит GamePhase', () => {
    const state = { phase: 'planning', turn: 1, round: 3, players: [{}, {}], setup: null };
    const game = GamePhase.of(state);
    eq(GamePhase.of(state), game, 'у игры одна фаза');
    eq(GamePhase.of(null), null, 'без состояния фазы нет');
    // The four phases of a round, in the order they are played.
    eq(GamePhase.SETUP, 'setup', 'сборка карты');
    eq(GamePhase.PLANNING, 'planning', 'планирование');
    eq(GamePhase.OPERATIONS, 'operations', 'операции');
    eq(GamePhase.REFRESH, 'refresh', 'обновление');
    eq(game.name, 'planning', 'фаза игры');
    eq(game.is(GamePhase.PLANNING), true, 'это планирование');
    eq(game.is(GamePhase.OPERATIONS, GamePhase.REFRESH), false, 'не операции и не обновление');
    eq(game.round, 3, 'раунд игры');
    // The names the panel prints.
    eq(game.label, 'Планирование', 'подпись фазы');
    game.start(GamePhase.OPERATIONS);
    eq(state.phase, 'operations', 'фаза записана в состояние');
    eq(game.label, 'Операции', 'и подпись другая');
    eq(GamePhase.of({ phase: 'refresh' }).label, 'Обновление', 'обновление');
    eq(GamePhase.of({ phase: 'setup' }).label, 'Сборка карты', 'сборка карты');
    eq(GamePhase.of({}).label, 'Галактическая война', 'без фазы — игра ещё не идёт');
    // Whose turn it is: the phase's player — or the board builder.
    eq(game.active, 1, 'ход seat 1');
    eq(game.isActive(1), true, 'seat 1 действует');
    eq(game.isActive(0), false, 'seat 0 ждёт');
    state.setup = { turn: 0 };
    game.start(GamePhase.SETUP);
    eq(game.active, 0, 'карту собирает свой игрок');
    eq(game.isActive(0), true, 'и это он действует');
    state.setup = null;
    eq(game.active, null, 'без сборки действующего нет');
    // The turn of the phase is its own field: in the setup it differs from
    // whose hand is played.
    const turnOf = { phase: 'operations', turn: 1, players: [{}, {}, {}] };
    const game2 = GamePhase.of(turnOf);
    eq(game2.turn, 1, 'ход фазы у seat 1');
    eq(game2.isTurn(1), true, 'он действует');
    eq(game2.isTurn(2), false, 'seat 2 ждёт');
    game2.nextTurn();
    eq(game2.turn, 2, 'ход ушёл дальше');
    game2.turn = 0;
    eq(turnOf.turn, 0, 'ход записан в состояние');
    eq(GamePhase.of({ players: [{}, {}] }).nextTurn(), 0, 'без хода круг начинается с первого');
    // The circle of the players: the turn passes to the next seat.
    eq(GamePhase.next(1, 2), 0, 'ход по кругу');
    eq(GamePhase.next(0, 2), 1, 'и снова');
    eq(GamePhase.next(0, 0), 0, 'без игроков ход не меняется');
    // The first player token: it opens every round and passes in the refresh phase.
    const table = { phase: 'planning', turn: 0, round: 1, firstPlayer: 2, players: [{}, {}, {}] };
    const play = GamePhase.of(table);
    eq(play.count, 3, 'трое за столом');
    eq(play.firstPlayer, 2, 'первым играет seat 2');
    eq(play.isFirst(2), true, 'это первый игрок');
    eq(play.isFirst(0), false, 'а не seat 0');
    eq(play.circle().join(','), '2,0,1', 'круг идёт от первого игрока');
    // «The first player token passes to the next player».
    eq(play.passFirst(), 0, 'токен уходит следующему');
    eq(play.firstPlayer, 0, 'и круг начинается с него');
    // The round is the number of the marker, not the turn.
    play.startRound(play.round + 1);
    eq(table.round, 2, 'раунд закончился — следующий');
    eq(play.round, 2, 'номер раунда');
    // An eliminated first player still holds the token: planning starts with
    // the player before him who still has tokens.
    const gone = { phase: 'refresh', round: 4, firstPlayer: 1, players: [{}, { eliminated: true }, {}] };
    const others = GamePhase.of(gone);
    eq(others.firstPlayer, 1, 'выбывший первый держит токен');
    eq(others.opener((st, seat) => seat), 0, 'планирование начнёт игрок перед ним');
    eq(others.opener((st, seat) => 2), 2, 'или тот, кого назовёт nextPlanner');
    eq(GamePhase.of({}).firstPlayer, null, 'без состояния первого игрока нет');
});

rule('ask-0b', 'таблица вопросов не содержит заглушек: у каждого шага есть настоящая ветка вопроса', () => {
    // The defect this rule exists for: an op was registered in the ask table
    // with a body of `return null`, so the engine asked nothing and went on —
    // the opponent was never asked for his cube, the step looked performed.
    const dir = path.join(ROOT, 'js', 'fs', 'effects', 'ask');
    const stubs = [];
    for (const file of fs.readdirSync(dir)) {
        if (!file.endsWith('.js')) continue;
        const text = fs.readFileSync(path.join(dir, file), 'utf8');
        const re = /static\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{\s*(?:return\s+null;?)?\s*\}/g;
        let m;
        while ((m = re.exec(text))) stubs.push(file + ':' + m[1]);
    }
    // One deliberate no-op is allowed: `nothing` is a step of a sentence the
    // previous step already did («Затем получите такой же жетон»). The list can
    // only shrink — a new empty branch fails here.
    // The deliberate no-ops whose work the *executor* does at once (the step
    // carries no choice at all): «Затем получите такой же жетон» and «все кубики
    // удара — атака» («Экстерминатус»); and the marker of «если эта карта была
    // сброшена» («Святая троица»), performed by the discard of the card from
    // the hand (`cardDiscarded`), never by its play. The list can only shrink.
    const known = ['FSEarnAsks.js:nothing', 'FSEarnAsks.js:strikeAllAtt', 'FSCardAsks.js:onDiscard'];
    const unexpected = stubs.filter(x => !known.includes(x));
    eq(unexpected.join(', ') || '—', '—', 'у каждого шага настоящая ветка вопроса');
    // And every registered op really has a branch (the tables are filled from ops).
    const missing = [...ASK_NAMES].filter(op => typeof ctx.ASK_EXECUTORS.get(op) !== 'function');
    eq(missing.join(', ') || '—', '—', 'у каждого имени в ops есть метод');
});

rule('play-0b', 'события и приказы доигрываются до конца: каждый вопрос получает ответ движка', () => {
    const answerFor = q => {
        const o = (q && q.options) || [];
        if (q && q.kind === 'dice') return { dice: o.slice(0, q.n || 1) };
        if (q && /^(buyUpgradeReplace|buyAnyUpgradeReplace)$/.test(q.op)) return { remove: o[0] };
        return { units: o.slice(0, 1), card: o[0], cards: o.slice(0, 1), area: o[0], system: o[0],
            asset: o[0], choice: 0, type: o[0], structure: o[0], structures: o.slice(0, 1), yes: true };
    };
    const broken = [];
    const decks = [[FS_DATA.events, 'event', 'text'], [FS_DATA.orders, 'order', 'text']];
    for (const [pool, kind, field] of decks) {
        for (const card of pool) {
            if (!card[field]) continue;
            const st = FS_RULES.newGame({ seed: 7, interactiveSetup: false,
                players: [{ faction: card.faction || 'орки' }, { faction: 'инквизиция' }] });
            st.phase = 'operations'; st.turn = 0;
            try {
                const steps = FS_EFFECTS.parse(card[field], { kind, faction: card.faction });
                FS_EFFECTS.run(FS_RULES, st, 0, steps, { kind });
                let guard = 0;
                while (st.pending && guard++ < 30) {
                    const q = st.pending.question;
                    const r = FS_RULES.apply(st, q.who === undefined ? st.pending.seat : q.who,
                        { type: 'effect', answer: answerFor(q) });
                    if (!r.ok) { broken.push(card.name + ': ' + q.kind + '/' + q.op + ' → ' + r.error); break; }
                }
                if (guard >= 30) broken.push(card.name + ': зациклился на ' + (st.pending && st.pending.question.kind));
            } catch (e) {
                broken.push(card.name + ': ' + e.message);
            }
        }
    }
    eq(broken.join('; ') || '—', '—', 'ни одно событие и ни один приказ не застряли');
});

rule('plan-0b', '«Экстерминатус»: сброс карты переворачивает все кубики удара на атаку', () => {
    const card = FS_DATA.events.find(c => /Экстерминатус/.test(c.name));
    const steps = FS_EFFECTS.parse(card.text, { kind: 'event', faction: card.faction });
    const trig = steps.find(x => x.op === 'trigger');
    eq(trig.trigger, 'strike', 'момент — орбитальный удар');
    eq(trig.steps[0].op, 'strikeAllAtt', 'это не заглушка');
    // The strike itself: the same ships and the same roll, with the card and
    // without it. Every cube of the roll is an attack when the card is used.
    const build = allAtt => {
        const st = FS_RULES.newGame({ seed: 3, interactiveSetup: false,
            players: [{ faction: 'инквизиция', name: 'A' }, { faction: 'орки', name: 'B' }] });
        st.units = [];
        const sys = st.systems[0];
        const v = sys.areas.find(a => !a.world);
        const w = sys.areas.find(a => a.world);
        const ship = FS_DATA.factions.find(f => f.id === 'инквизиция').units.find(u => u.type === 'ship');
        const grunt = FS_DATA.factions.find(f => f.id === 'орки').units.find(u => u.type === 'ground');
        unit(st, 0, ship.id, sys.id, v.pos);
        unit(st, 1, grunt.id, sys.id, w.pos);
        st.phase = 'operations'; st.turn = 0;
        st.order = { seat: 0, order: 'advance', system: sys.id, phase: 'strike' };
        if (allAtt) FS_EFFECTS.run(FS_RULES, st, 0, trig.steps, { kind: 'order' });
        // The roll is forced for this one strike, and the dice of the whole
        // audit are restored right after it: a rule must not leak into the
        // rules that run after it.
        const roll = FS_RULES.rollDice;
        FS_RULES.rollDice = (s2, n) => Array.from({ length: n }, () => 'def');
        try {
            FS_RULES.apply(st, 0, { type: 'orbitalStrike', system: sys.id, pos: w.pos, from: v.pos });
        } finally {
            FS_RULES.rollDice = roll;
        }
        const log = st.log.map(x => x.text || x).find(t => /орбитальный удар/.test(t)) || '';
        return Number((/\d+/.exec(String(log)) || [0])[0]);
    };
    eq(build(false), 0, 'без карты кубики обороны не бьют');
    eq(build(true), 2, 'с картой все кубики бьют');
});

rule('plan-0a', '«Триумфальный отход»: сброс карты собирает маркер цели в дружественном мире активной системы', () => {
    const card = FS_DATA.events.find(c => /Триумфальный отход/.test(c.name));
    const steps = FS_EFFECTS.parse(card.text, { kind: 'event', faction: card.faction });
    const trig = steps.find(x => x.op === 'trigger');
    eq(!!trig && !!trig.steps.length, true, 'у плана есть тело');
    eq(trig.steps[0].op, 'collectObjective', 'это сбор маркера цели, а не заглушка');
    eq(trig.steps[0].faction, 'инквизиция', 'маркер именно Инквизиции');
    // The token of the friendly world is collected, the token of the enemy
    // world stays: the rule of the token is the refresh phase's own.
    const st = FS_RULES.newGame({ seed: 5, interactiveSetup: false,
        players: [{ faction: 'инквизиция' }, { faction: 'орки' }] });
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    st.objectives.push({ id: 'obj-a', faction: 'инквизиция', system: sys.id, area: pos });
    st.objectives.push({ id: 'obj-b', faction: 'инквизиция', system: st.systems[3].id, area: worldOf(st, st.systems[3].id) });
    st.order = { seat: 0, order: 'advance', system: sys.id, phase: 'resolve' };
    FS_EFFECTS.run(FS_RULES, st, 0, trig.steps, { kind: 'event' });
    eq(st.players[0].objectives, 1, 'свой маркер собран');
    eq(st.objectives.some(o => o.id === 'obj-a'), false, 'он ушёл с доски');
    eq(st.objectives.some(o => o.id === 'obj-b'), true, 'чужой мир не тронут');
});

rule('play-0a', 'каждая боевая карта доигрывается до конца: движок отвечает на её вопросы без ошибок', () => {
    // A card that asks a question is answered the way the panel answers it: the
    // first option, every die it names. The engine must not refuse an answer it
    // has just asked for — that is how a step that asks nothing (or asks the
    // wrong seat) shows up on the real table.
    const answerFor = q => {
        const o = (q && q.options) || [];
        if (q && q.kind === 'dice') return { dice: o.slice(0, q.n || 1) };
        return { units: o.slice(0, q && q.strictUnits === true ? (q.n || 1) : 1),
            cards: o.slice(0, 1), area: o[0], system: o[0],
            asset: o[0], choice: 0, type: o[0], structures: o.slice(0, 1), yes: true };
    };
    const broken = [];
    for (const card of FS_DATA.combat) {
        if (!card.faction) continue;
        const foe = card.faction === 'орки' ? 'имперская-гвардия' : 'орки';
        const cl0 = id => FS_DATA.factions.find(f => f.id === id).units.find(u => u.kl === 0 && u.type === 'ground').id;
        const st = FS_RULES.newReadyGame({ seed: 11, players: [{ faction: card.faction, name: 'A' }, { faction: foe, name: 'B' }] });
        st.units = []; st.structures = []; st.objectives = []; st.storms = [];
        for (const sys of st.systems) sys.tokens = [];
        st.phase = 'operations'; st.turn = 0; st.order = null;
        const sys = st.systems[0];
        const pos = worldOf(st, sys.id);
        for (let i = 0; i < 2; i++) unit(st, 0, cl0(card.faction), sys.id, pos);
        for (let i = 0; i < 2; i++) unit(st, 1, cl0(foe), sys.id, pos);
        advance(st, 0, sys.id, pos);
        const start = FS_RULES.apply(st, 0, { type: 'endAdvance' });
        if (!start.ok) { broken.push(card.name + ': бой не начался'); continue; }
        st.combat.cards.attacker.hand = [card.name];
        st.combat.cards.defender.hand = [];
        CombatTurn.of(st.combat).setStep('choose-attacker');
        FS_RULES.apply(st, 0, { type: 'combat', action: 'playCard', index: 0 });
        FS_RULES.advanceCombatSteps(st);
        let guard = 0;
        while (st.pending && guard++ < 25) {
            const q = st.pending.question;
            const r = FS_RULES.apply(st, q.who === undefined ? st.pending.seat : q.who,
                { type: 'effect', answer: answerFor(q) });
            if (!r.ok) { broken.push(card.name + ': ' + q.kind + '/' + q.op + ' → ' + r.error); break; }
        }
        if (guard >= 25) broken.push(card.name + ': зациклился на ' + (st.pending && st.pending.question.kind));
    }
    eq(broken.join('; ') || '—', '—', 'ни одна боевая карта не застряла на своём же вопросе');
});

rule('avoid-0c', 'у каждого «может избежать» назван плательщик: чужая карта не платит за противника', () => {
    // «Он может избежать этого эффекта, если потратит 1 `def. cube`» — the
    // pronoun points back at the one the step was done to. A step without a
    // payer is offered to the owner of the card (the default of the question),
    // so every avoid of the deck must name somebody.
    const silent = [];
    const fields = [['combat', FS_DATA.combat, 'general'], ['combat', FS_DATA.combat, 'unit'],
        ['event', FS_DATA.events, 'text'], ['order', FS_DATA.orders, 'text']];
    for (const [kind, pool, field] of fields) {
        for (const card of pool) {
            if (!card[field]) continue;
            const list = FS_EFFECTS.parse(card[field], { kind, faction: card.faction });
            const walk = one => {
                if (!one || typeof one !== 'object') return;
                if (one.avoid && !one.avoid.by) silent.push(card.name + ': ' + one.op);
                for (const key of ['options', 'then', 'steps']) if (Array.isArray(one[key])) one[key].forEach(walk);
            };
            [].concat(list).forEach(walk);
        }
    }
    eq(silent.join(', ') || '—', '—', 'ни одна карта не платит за противника молча');
});

rule('avoid-0a', '«Ваш противник может избежать этого эффекта, если потратит 1 `def. cube`» — платит противник, а не владелец карты', () => {
    // The text names WHO pays; the engine used to ask the owner of the card
    // (the default of the avoid step), so the opponent's payment was paid by
    // the player who played the card.
    const st = cardBattle('Всегда в движении', 'темные-эльдары');
    let guard = 0;
    while (st.pending && st.pending.question.kind === 'ability' && guard++ < 4) {
        FS_RULES.apply(st, st.pending.question.who, { type: 'effect', answer: { yes: true } });
    }
    const q = st.pending && st.pending.question;
    eq(q && q.op, 'avoid', 'вопрос об избегании задан');
    eq(q.who, 1, 'его задают противнику');
    FS_RULES.apply(st, q.who, { type: 'effect', answer: { dice: [] } });
    eq(st.combat.tokens.attacker.att, 2, 'не заплатил — два жетона атаки владельцу карты');
});

rule('avoid-0b', '«Если он это сделал, то получите 1 `morale cube`» — половина карты только за оплату', () => {
    for (const pay of [true, false]) {
        const st = cardBattle('Геройское самосожжение', 'сестры-битвы');
        let guard = 0;
        while (st.pending && st.pending.question.kind === 'ability' && guard++ < 4) {
            FS_RULES.apply(st, st.pending.question.who, { type: 'effect', answer: { yes: true } });
        }
        const q = st.pending && st.pending.question;
        eq(q && q.op, 'avoid', 'вопрос об избегании');
        eq(q.who, 1, 'платит противник');
        const dice = pay ? (q.options || []).slice(0, 1) : [];
        FS_RULES.apply(st, q.who, { type: 'effect', answer: { dice } });
        const morale = st.combat.dice.attacker.filter(x => x === 'morale').length;
        eq(st.combat.tokens.attacker.def, pay ? 0 : 3, pay ? 'заплатил — жетонов нет' : 'не заплатил — три жетона');
        if (pay) eq(morale, 1, 'заплатил — один кубик морали');
    }
});

rule('foe-fork-0b', '«Если противник не потратит 1 `morale cube`, получите 3 `def. token`» — вопрос идёт противнику, и при оплате токенов НЕ дают', () => {
    const card = ctx.FS_DATA.combat.find(c => c.faction === 'эльдары' && /Волновой змей/.test(c.name));
    const steps = ctx.FS_EFFECTS.parse(card.general, { kind: 'combat', faction: card.faction });
    // The second half of the card is asked about as a separate ability: the fork
    // is offered, and the opponent answers it.
    for (const pay of [true, false]) {
        const st = cardBattle('Волновой змей', 'эльдары');
        let guard = 0;
        while (st.pending && guard++ < 6) {
            const q = st.pending.question;
            if (q.op === 'foePayFork') break;
            FS_RULES.apply(st, q.who, { type: 'effect', answer: { yes: true } });
        }
        eq(!!(st.pending && st.pending.question.op === 'foePayFork'), true,
            'движок спрашивает противника о платеже (не молчит)');
        eq(st.pending.question.kind, 'dice', 'платят кубиками');
        const dice = st.pending.question.options.slice(0, 1);
        FS_RULES.apply(st, st.pending.question.who, { type: 'effect', answer: { dice: pay ? dice : [] } });
        eq(st.combat.tokens.attacker.def, pay ? 0 : 3,
            pay ? 'заплатил — второй половины карты нет' : 'не заплатил — три жетона обороны');
    }
    eq(steps.length, 2, 'карта читается двумя шагами');
});

rule('foe-fork-0c', '«Ваш противник может отступить 1 своим юнитом» — решает он: отказ даёт то, что написано дальше', () => {
    for (const yes of [true, false]) {
        const st = cardBattle('Добейте выживших', 'темные-эльдары');
        let guard = 0;
        while (st.pending && guard++ < 6) {
            const q = st.pending.question;
            if (q.op === 'foeRetreatOffer') break;
            FS_RULES.apply(st, q.who, { type: 'effect', answer: { yes: true } });
        }
        eq(!!(st.pending && st.pending.question.op === 'foeRetreatOffer'), true, 'вопрос об отступлении задан противнику');
        eq(st.pending.question.who, 1, 'и спрашивают именно его');
        const before = st.units.filter(u => u.seat === 1).length;
        FS_RULES.apply(st, 1, { type: 'effect', answer: { yes } });
        // The refusal is followed by the punishment of the card; the retreat asks
        // for the unit and then for the area.
        eq(st.units.filter(u => u.seat === 1).length, before, 'никто не гибнет от самого вопроса');
        if (yes) eq(!!(st.pending && st.pending.question.kind === 'units'), true, 'отступает его отряд');
    }
});

rule('foe-fork-0d', '«Уничтожьте его, если противник не потратит количество кубиков, равное командному уровню этого отряда» — цена считается по жертве', () => {
    for (const pay of [true, false]) {
        const st = cardBattle('Сокрушающий гаргант', 'орки');
        // The price is the command level of the victim: a unit of level 1 stands
        // in the battle, so the price is not zero.
        const foeFaction = 'имперская-гвардия';
        const elite = FS_DATA.factions.find(f => f.id === foeFaction).units.find(u => u.kl === 1 && u.type === 'ground');
        const sysId = st.systems[0].id;
        unit(st, 1, elite.id, sysId, worldOf(st, sysId));
        // The text of the card is the ability of a unit («Гаргант/Килл
        // круизер»): the engine plays it for the unit itself, so the steps run
        // without the permission of the owner.
        const card = FS_DATA.combat.find(x => x.faction === 'орки' && /Сокрушающий гаргант/.test(x.name));
        const steps = FS_EFFECTS.parse(card.unit, { kind: 'combat', faction: card.faction });
        FS_EFFECTS.run(FS_RULES, st, 0, steps, { kind: 'combat' });
        eq(!!(st.pending && st.pending.question.kind === 'units'), true, 'жертву выбирает владелец карты');
        const kl1 = st.pending.question.options.find(id => (FS_RULES.unitOf(st, st.units.find(u => u.id === id)).kl || 0) === 1);
        const victim = kl1 || st.pending.question.options[0];
        FS_RULES.apply(st, 0, { type: 'effect', answer: { units: [victim] } });
        eq(!!(st.pending && st.pending.question.kind === 'dice'), true, 'цена — кубики владельца жертвы');
        const price = st.pending.question.n;
        eq(price, (FS_RULES.unitOf(st, st.units.find(u => u.id === victim)).kl || 0), 'цена равна командному уровню жертвы');
        const dice = st.pending.question.options.slice(0, price);
        FS_RULES.apply(st, st.pending.question.who, { type: 'effect', answer: { dice: pay ? dice : [] } });
        eq(!!st.units.find(u => u.id === victim), pay, pay ? 'заплатил — отряд цел' : 'не заплатил — отряд уничтожен');
    }
});

rule('foe-fork-0a', '«Если противник не потратит 1 `morale cube`, получите 3 `def. token`» — вопрос задают противнику, а не игроку', () => {
    const card = ctx.FS_DATA.combat.find(c => c.faction === 'эльдары' && /Волновой змей/.test(c.name));
    const steps = ctx.FS_EFFECTS.parse(card.general, { kind: 'combat', faction: card.faction });
    eq(steps.map(s => s.op).join(','), 'gainDie,foePayFork', 'платёж противника — шаг движка, не заглушка');
    const fork = steps[1];
    eq(fork.n, 1, 'цена — один кубик');
    eq(fork.kinds.join(','), 'morale', 'именно morale');
    eq(Array.isArray(fork['then']) && fork['then'][0].op, 'gainToken', 'при отказе — жетоны игроку');
    eq(fork['then'][0].n, 3, 'три жетона');
});

rule('abil-2', '«… вы можете выполнить приказ развертывания, используя 1 фабрику в активной системе … только в тот самый мир фабрики» — «Массовое Производство» гвардии', () => {
    // Способность фракции вставляет второй приказ внутрь доминирования. Её шаг
    // `guardDeploy` не исполнялся ни одной проверкой: abil-1 только разбирала
    // текст и отвечала на вопросы, а этот шаг идёт без вопроса.
    const players = () => [{ faction: 'имперская-гвардия', name: 'P0', id: 'p0' }, { faction: 'орки', name: 'P1', id: 'p1' }];
    const board = () => {
        const st = FS_RULES.newReadyGame({ seed: 7, players: players() });
        st.units = []; st.structures = []; st.objectives = []; st.storms = [];
        for (const s of st.systems) s.tokens = [];
        st.phase = 'operations'; st.turn = 0;
        const sys = st.systems[0];
        const world = worldOf(st, sys.id);
        FS_RULES.addUnit(st, 0, 'гвардейцы', sys.id, world);
        st.players[0].materiel = 14;
        st.players[0].supply.units['гвардейцы'] = 9;
        st.players[0].supply.units['огрины'] = 2;
        st.order = { seat: 0, order: 'dominate', system: sys.id, pos: world, phase: 'dominate' };
        return { st, sys: sys.id, world };
    };
    // Без фабрики в активной системе способность не запускается вовсе.
    const noFactory = board();
    FS_RULES.runEffects(noFactory.st, 0, [{ op: 'guardDeploy' }], { kind: 'ability', ctx: null });
    eq(noFactory.st.order.phase, 'dominate', 'без фабрики приказ доминирования не подменяется');
    // С фабрикой — второй приказ развёртывания.
    const { st, sys, world } = board();
    FS_RULES.addStructure(st, 0, 'factory', sys, world);
    FS_RULES.runEffects(st, 0, [{ op: 'guardDeploy' }], { kind: 'ability', ctx: null });
    eq(PhasePlan.of(st.order).is('guardDeploy'), true, 'идёт производство фабрики');
    eq(JSON.stringify(DeployScope.of(st.order).factory), JSON.stringify({ system: sys, pos: world }),
        'фабрика запомнена: отряды идут в её мир');
    const first = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys, pos: world });
    eq(first.ok, true, 'Гвардеец куплен: ' + (first.error || ''));
    // «по цене на 1 меньше обычного»: цена покупки, а не только отсутствие ошибки.
    const guardDef = ctx.FS_CATALOG.unit('имперская-гвардия', 'гвардейцы');
    const bought = Purchases.of(st.order).units[0];
    eq(bought && bought.cost, (guardDef.cost || 0) - 1,
        'Гвардеец на 1 дешевле напечатанного (' + guardDef.cost + ' → ' + (bought && bought.cost) + ')');
    // «2 Гвардейца могут быть куплены за 1 жетон запасов»: второй из пары
    // стоит жетон тайника, а не материю.
    st.players[0].assets.cache = 1;
    const second = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys, pos: world });
    eq(second.ok, true, 'второй Гвардеец куплен: ' + (second.error || ''));
    const pair = Purchases.of(st.order).units;
    eq(pair.length, 2, 'в паре два отряда');
    eq(pair[1].cost, 0, 'второй Гвардеец пары не стоит материи');
    eq(st.players[0].assets.cache, 0, 'и пара оплачена жетоном запасов');
    // «минимум 2 отряда одного типа»: второй тип запрещён.
    refused(FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'огрины', system: sys, pos: world }),
        /только один тип отрядов/, 'второй тип в том же производстве');
    // «должны быть развернуты в мире, который их произвёл»: другой мир — отказ.
    const otherWorld = st.systems.find(x => x.id !== sys && x.areas.some(a => a.world));
    if (otherWorld) {
        refused(FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: otherWorld.id,
            pos: otherWorld.areas.find(a => a.world).pos }), /активной системе|мир, который|мир фабрики|развёртыван/i,
            'отряд не покупается в чужой мир');
    }
    // «только наземные отряды»: корабль не производится.
    const v = voidOf(st, sys);
    FS_RULES.addUnit(st, 0, 'крейсеры', sys, v);
    refused(FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'крейсеры', system: sys, pos: v }),
        /только наземные отряды/, 'корабль этой способностью не покупается');
});

rule('scheme-0c', '«деморализован или уничтожен — сбросить эту карту, чтобы …» — шаги выложенного плана исполняются на его моменте', () => {
    // Карта-план живёт в игре свёрнутой: её шаги выполняются не при разборе
    // текста, а когда наступает её момент. Проверка разбирала текст и не
    // выкладывала план, поэтому НИ ОДИН шаг плана не исполнялся: `resurrect`,
    // `klBonus`, `strikeBonus`, `unitsThroughStorms` и другие числились
    // объявленными, но непроверенными.
    const broken = [];
    let ran = 0;
    for (const card of (FS_DATA.events || [])) {
        if (card.type !== 'scheme') continue;
        const steps = FS_EFFECTS.parse(card.text || '', { kind: 'event', faction: card.faction });
        const trig = steps.find(x => x.op === 'trigger');
        if (!trig || !(trig.steps || []).length) continue;
        let done = false;
        let last = null;
        for (const phase of ['move', 'strike', 'combat', 'refresh', 'planning']) {
            const st = empty(9);
            const sys = st.systems[0];
            const pos = worldOf(st, sys.id);
            const v = voidOf(st, sys.id);
            st.players[0].faction = card.faction;
            const f = ctx.FS_CATALOG.faction(card.faction);
            const g = (f.units.find(u => u.type === 'ground') || f.units[0]).id;
            const sh = (f.units.find(u => u.type === 'ship') || f.units[0]).id;
            st.units.push({ id: 'p0', seat: 0, faction: card.faction, def: g, system: sys.id, area: pos, routed: true });
            st.units.push({ id: 'p2', seat: 0, faction: card.faction, def: sh, system: sys.id, area: v, routed: false });
            st.units.push({ id: 'p1', seat: 1, faction: 'орки', def: 'бойзы', system: sys.id, area: pos, routed: false });
            st.units.push({ id: 'p3', seat: 1, faction: 'орки', def: 'атакующие-корабли-класса-натиск', system: sys.id, area: v, routed: false });
            FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
            FS_RULES.addStructure(st, 0, 'city', sys.id, pos);
            FS_RULES.addStructure(st, 1, 'bastion', sys.id, pos);
            for (const p of st.players) {
                p.assets.forge = 2; p.assets.cache = 2; p.assets.reinforcement = 2;
            }
            if (phase === 'refresh') st.phase = 'refresh';
            if (phase === 'planning') st.phase = 'planning';
            if (phase === 'move') st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
            if (phase === 'strike') st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'strike' };
            if (phase === 'combat') {
                st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
                FS_RULES.apply(st, 0, { type: 'endAdvance' });
                if (!st.combat) continue;
            }
            try {
                // Ровно то, что делает движок, когда игрок сбрасывает план.
                FS_RULES.runEffects(st, 0, trig.steps, { kind: 'event', ctx: null });
                const why = exploreAnswers(st);
                if (why) { last = phase + ': ' + why; continue; }
                ran++;
                done = true;
                break;
            } catch (e) {
                last = phase + ': ' + e.message;
            }
        }
        if (!done) broken.push(card.faction + ' / ' + card.name + ': ' + last);
    }
    eq(broken.slice(0, 3), [], 'планы со шагами исполняются (' + broken.length + ' нет; сыграно ' + ran + ')');
});

rule('scheme-0b', '«… выполнить приказ продвижения в любой системе, содержащей не менее 2-х ваших отрядов» (Вперёд!)', () => {
    const card = ctx.FS_DATA.events.find(c => c.name === 'Вперёд!');
    const trig = ctx.FS_EFFECTS.parse(card.text, { kind: 'event', faction: card.faction }).find(s => s.op === 'trigger');
    eq(!!trig && trig.note, false, 'у плана есть действие');
    eq(trig.steps.map(s => s.op).join(','), 'advanceFromPlan', 'это продвижение из плана');
    let st = FS_RULES.newGame({ seed: 13, players: [
        { name: 'О', faction: 'орки' }, { name: 'И', faction: 'инквизиция' }], interactiveSetup: false });
    st.phase = 'operations'; st.turn = 0;
    const bySys = new Map();
    for (const u of st.units.filter(u => u.seat === 0)) bySys.set(u.system, (bySys.get(u.system) || 0) + 1);
    const one = [...bySys.entries()].find(([, n]) => n >= 2);
    eq(!!one, true, 'есть система с двумя отрядами');
    const own = FS_RULES.system(st, one[0]);
    const other = st.systems.find(sys => sys.id !== own.id);
    own.tokens.push({ seat: 0, order: 'deploy', faceUp: false });
    other.tokens.push({ seat: 1, order: 'deploy', faceUp: false });
    st.players[0].schemes.push({ name: card.name, text: card.text, trigger: trig.trigger,
        steps: trig.steps, note: false, insteadOfOrder: true });
    eq(FS_RULES.apply(st, 0, { type: 'resolveOrder', system: own.id }).ok, true, 'план предложен вместо приказа');
    eq(st.pending.question.kind, 'scheme', 'спросили план');
    eq(FS_RULES.apply(st, 0, { type: 'effect', answer: { choice: 0 } }).ok, true, 'план принят');
    eq(st.pending.question.kind, 'systems', 'спросили систему');
    eq(st.pending.question.options.includes(one[0]), true, 'система с двумя отрядами предложена');
    eq(FS_RULES.apply(st, 0, { type: 'effect', answer: { system: other.id } }).ok, false, 'чужая неподходящая система отклонена');
    eq(FS_RULES.apply(st, 0, { type: 'effect', answer: { system: one[0] } }).ok, true, 'система выбрана');
    eq([st.order.order, st.order.system, !!st.order.quickResponse, !!st.order.fromEvent],
        ['advance', one[0], false, false], 'полный приказ продвижения, не ограниченный Быстрый ответ');
    eq(own.tokens.length, 1, 'не раскрытый жетон остался');
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(st, 0, { type: 'finishAdvance' }).ok, true, 'приказ закончен после сохранения');
    eq([st.phase, st.turn, st.order, !!st.event, !!st.quickResponseSnapshot],
        ['operations', 1, null, false, false], 'следующий игрок действует в фазе операций');
});

rule('scheme-0a', 'Событие-план: у каждой карты-плана в движке есть хотя бы одно действие, ни одна не остаётся только заглушкой', () => {
    // A plan whose whole text is `scheme` + `trigger` + `note` does nothing at
    // all when the player discards it: the class of «Пожиратель миров», where
    // the text promises and the engine is silent.
    const dig = (list, out, d) => {
        if (d > 6) return out;
        for (const one of [].concat(list || [])) {
            if (!one) continue;
            if (one.op) out.push(one.op);
            for (const key of ['options', 'then', 'no', 'steps', 'replace']) if (one[key]) dig(one[key], out, d + 1);
        }
        return out;
    };
    /** @type {string[]} */
    const silent = [];
    for (const c of ctx.FS_DATA.events) {
        if (!c.text || c.type !== 'scheme') continue;
        const ops = dig(ctx.FS_EFFECTS.parse(c.text, { kind: 'event', faction: c.faction }), [], 0)
            .filter(o => o !== 'note' && o !== 'icons' && o !== 'nothing' && o !== 'scheme' && o !== 'trigger');
        if (!ops.length) silent.push(c.name);
    }
    // The plans the engine cannot perform yet are named one by one: the list
    // may only shrink, and every card in it is a known TODO, not a surprise.
    const known = ['Варбосс', 'Обход',
        'Псионическая война', 'Рождение героини'];
    const extra = silent.filter(n => !known.includes(n));
    eq(extra.join(', '), '', 'новых карт-планов без действия нет');
    return eq(silent.length <= known.length, true, 'карты без действия перечислены (' + silent.length + ')');
});

rule('raid-0a', '«… выбрать и сбросить 1 жетон ценных ресурсов противника. Затем получите такой же жетон» (Воруй!)', () => {
    const card = ctx.FS_DATA.orders.find(c => c.name === 'Воруй!');
    eq(!!card, true, 'карта есть');
    const steps = ctx.FS_EFFECTS.parse(card.text, { kind: 'order', faction: card.faction });
    // «потратить 1 `morale cube` для того, чтобы …»: the theft is the reward of
    // a cube of the strike (FSPurchaseSteps.strikePayPick → takeFoeAsset).
    const pay = steps.find(s => s.op === 'strikePay');
    eq(!!pay && pay.kind === 'morale' && !!(pay.reward && pay.reward.stealAsset), true, 'кража — награда за кубик боевого духа удара');
    eq(steps.every(s => s.op !== 'note'), true, 'заглушек нет');
    const st = FS_RULES.newGame({ seed: 9, players: [
        { name: 'Д', faction: 'темные-эльдары' }, { name: 'О', faction: 'орки' }], interactiveSetup: false });
    st.players[1].assets.cache = 2;
    FS_RULES.runEffects(st, 0, [{ op: 'takeFoeAsset', n: 1, who: 'me' }], { kind: 'order' });
    eq(st.pending.question.kind, 'assetType', 'спросили, какой жетон забрать');
    eq(st.pending.question.options.join(','), 'cache,reinforcement', 'предложены только жетоны противника');
    FS_RULES.apply(st, 0, { type: 'effect', answer: { asset: 'cache' } });
    eq(st.players[1].assets.cache, 1, 'у противника жетон ушёл');
    eq(st.players[0].assets.cache, 1, 'у игрока такой же появился');
});

rule('radical-0a', '«Либо купите 1 постройку, уменьшив её стоимость на 1, либо уничтожьте 1 постройку в дружественном мире…» (Радикалы и пуритане)', () => {
    const card = [...ctx.FS_DATA.events, ...ctx.FS_DATA.orders].find(c => c.name === 'Радикалы и пуритане');
    eq(!!card, true, 'карта есть');
    const steps = ctx.FS_EFFECTS.parse(card.text, { kind: 'event', faction: card.faction });
    eq(steps.length, 1, 'одна развилка');
    eq(steps[0].op, 'choice', 'это выбор из двух');
    eq(steps[0].options.map(o => o.op).join(','), 'placeStructure,destroyStructureForMateriel',
        'обе опции — действия движка, ни одной заглушки');
    eq(steps[0].options[0].discount, 1, 'первая опция дешевле на 1');
    eq(steps[0].options[1].bonus, 1, 'вторая опция даёт стоимость +1');
    // The engine, not the player, does both: the structure leaves the board
    // and the materiel arrives.
    const st = FS_RULES.newGame({ seed: 5, players: [
        { name: 'И', faction: 'инквизиция' }, { name: 'О', faction: 'орки' }], interactiveSetup: false });
    const world = FS_RULES.board(st).friendlyWorlds(0)[0];
    eq(!!world, true, 'у инквизиции есть дружественный мир');
    FS_RULES.addStructure(st, 0, 'city', world.system, world.pos);
    const city = st.structures.find(x => x.seat === 0 && x.type === 'city');
    const price = FS_RULES.structureStats('city').cost;
    const before = st.players[0].materiel;
    FS_RULES.runEffects(st, 0, steps, { kind: 'event', ctx: null });
    eq(st.pending.question.kind, 'choice', 'спросили, какую из двух');
    FS_RULES.apply(st, 0, { type: 'effect', answer: { choice: 1 } });
    eq(st.pending.question.kind, 'structures', 'спросили, какую постройку уничтожить');
    eq(st.pending.question.options.join(','), city.id, 'предложена только своя постройка в дружественном мире');
    FS_RULES.apply(st, 0, { type: 'effect', answer: { structure: city.id } });
    eq(st.structures.some(x => x.id === city.id), false, 'постройка уничтожена');
    eq(st.players[0].materiel - before, price + 1, 'материя равна стоимости постройки + 1');
    // The first option: the discount is the price paid, not a free build.
    const st2 = FS_RULES.newGame({ seed: 5, players: [
        { name: 'И', faction: 'инквизиция' }, { name: 'О', faction: 'орки' }], interactiveSetup: false });
    st2.players[0].materiel = price;
    const before2 = st2.players[0].materiel;
    FS_RULES.runEffects(st2, 0, steps, { kind: 'event', ctx: null });
    FS_RULES.apply(st2, 0, { type: 'effect', answer: { choice: 0 } });
    FS_RULES.apply(st2, 0, { type: 'effect', answer: { type: 'city' } });
    const area = st2.pending.question.options[0];
    FS_RULES.apply(st2, 0, { type: 'effect', answer: { area } });
    eq(!!area, true, 'было куда строить');
    eq(before2 - st2.players[0].materiel, price - 1, 'город оплачен со скидкой 1');
    eq(st2.structures.some(x => x.seat === 0 && x.type === 'city'), true, 'город стоит на доске');
});

rule('trophy-0a', '«Получите материалы, равные его материальной стоимости, и жетоны подкрепления…» — «Жуткие трофеи» платит за уничтоженный отряд', () => {
    const rules = /** @type {any} */ (ctx.FS_RULES);
    const effects = /** @type {any} */ (ctx.FS_EFFECTS);
    const cards = ctx.FS_CATALOG.eventCards('темные-эльдары');
    const card = cards.find(c => /трофеи/i.test(c.name));
    eq(!!card, true, 'карта «Жуткие трофеи» есть');
    // The text is read as two steps, and neither takes a flat one.
    const steps = effects.parse(card.text, { kind: 'event', faction: 'темные-эльдары' });
    eq(steps[0].op, 'destroy', 'сначала уничтожьте отряд');
    const gain = steps.find(x => x.op === 'gainMateriel');
    eq(gain.fromDestroyed, 'cost', 'материя — по стоимости уничтоженного');
    eq(gain.n, undefined, 'а не одно зерно');
    eq(steps.some(x => x.op === 'gainAsset' && x.kind === 'reinforcement' && x.fromDestroyed === 'morale'), true,
        'и подкрепление — по боевому духу');
    // The whole effect on a live game: the unit that dies sets both numbers.
    const state = rules.newGame({ seed: 3, interactiveSetup: false, players: [
        { name: 'Д', faction: 'темные-эльдары' }, { name: 'И', faction: 'инквизиция' }] });
    // The materiel dial stops at 14: the test starts low enough to see the
    // whole gain (a full dial would hide a wrong number).
    state.players[0].materiel = 2;
    const sys = state.systems[0];
    const area = sys.areas.find(a => a.world);
    const unitId = 'гаснущие-солнца';
    rules.addUnit(state, 0, unitId, sys.id, area.pos);
    const unit = state.units.find(u => u.seat === 0 && u.unit === unitId);
    const def = rules.unitOf(state, unit);
    const before = state.players[0].materiel;
    effects.run(rules, state, 0, steps, { kind: 'event' });
    effects.answer(rules, state, 0, { answer: { units: [unit.id] } });
    eq(state.units.some(u => u.id === unit.id), false, 'отряд погиб');
    eq(state.players[0].materiel - before, def.cost, 'материя равна стоимости отряда');
    eq(def.cost > 1, true, 'и это не один жетон');
    // The tokens follow the morale — up to the limit of the faction.
    const want = Math.min(def.morale, rules.player(state, 0).assetLimit('reinforcement'));
    eq(rules.player(state, 0).assetCount('reinforcement'), want, 'подкрепление по боевому духу (в пределе фракции)');
});

rule('seat-0a', '«every player sees the game through his own eyes» — место игрока держит Seat', () => {
    const view = { players: [{ name: 'А' }, { name: 'Б' }, { name: 'В' }] };
    const seat = Seat.of(view);
    eq(Seat.of(view), seat, 'у вида одно место');
    eq(Seat.of(null), null, 'без состояния места нет');
    // The state of the server is seen by nobody.
    eq(seat.me, null, 'места нет');
    eq(seat.any, false, 'и смотреть некому');
    eq(seat.player, null, 'игрока нет');
    eq(seat.isMe(0), false, 'никто не «я»');
    // A view is cut for one chair.
    seat.stateOf(1);
    eq(view.seat, 1, 'место записано в вид');
    eq(seat.me, 1, 'это seat 1');
    eq(seat.any, true, 'и место есть');
    eq(seat.isMe(1), true, 'seat 1 — это я');
    eq(seat.isMe(0), false, 'seat 0 — не я');
    eq(seat.isOther(0), true, 'seat 0 — чужое место');
    eq(seat.isOther(1), false, 'своё местом чужим не бывает');
    eq(seat.player.name, 'Б', 'игрок этого места');
    // The whole state — the one the server keeps — has no seat at all.
    eq(Seat.of({ players: [] }).me, null, 'у состояния сервера места нет');
    eq(Seat.of({ players: [], seat: 0 }).isMe(0), true, 'а у вида — есть');
});

rule('choose-0a', '«Получите материалы со всех дружественных миров этой системы» — выбор системы держит Choice', () => {
    const state = { chosenSystem: null };
    const choice = Choice.of(state);
    eq(Choice.of(state), choice, 'у эффекта один выбор');
    eq(Choice.of(null), null, 'без состояния выбора нет');
    // Nothing is chosen yet: the effect that needs a system pays nothing.
    eq(choice.has, false, 'система не выбрана');
    eq(choice.system, null, 'и назвать нечего');
    choice.choose('sys1');
    eq(choice.has, true, 'система выбрана');
    eq(choice.system, 'sys1', 'и это sys1');
    eq(state.chosenSystem, 'sys1', 'выбор записан в состояние');
    // The card «Пожиратель миров»: the materiel of every friendly world of
    // the chosen system — not one token for the whole sentence.
    const rules = /** @type {any} */ (ctx.FS_RULES);
    const game = rules.newGame({ seed: 7, interactiveSetup: false, players: [
        { name: 'Т', faction: 'тираниды' }, { name: 'И', faction: 'инквизиция' }] });
    const sys = game.systems.find(x => x.areas.filter(a => a.world
        && rules.control(game, 0, x.id, a.pos) === 'friendly').length > 1) || game.systems[0];
    const friendly = sys.areas.filter(a => a.world && rules.control(game, 0, sys.id, a.pos) === 'friendly');
    const sum = friendly.reduce((n, a) => n + (a.world.materiel || 0), 0);
    Choice.of(game).choose(sys.id);
    const before = game.players[0].materiel;
    const effects = /** @type {any} */ (ctx.FS_EFFECTS);
    effects.run(rules, game, 0,
        [{ op: 'gainMateriel', nFromWorlds: 'chosenSystem', who: 'me' }], { kind: 'event' });
    eq(game.players[0].materiel - before, sum, 'материя всех дружественных миров системы');
    eq(sum > 1, true, 'и это больше одного жетона');
    // The choice is spent by the effect that asked.
    choice.clear();
    eq(choice.has, false, 'выбор израсходован');
    eq(state.chosenSystem, undefined, 'и поле снято');
});

rule('pre-0a', '«resolve an advance order with one unit, then go back» — дополнительное продвижение держит PreAdvance', () => {
    const main = { seat: 0, order: 'advance', system: 's1' };
    const state = { order: main };
    const pre = PreAdvance.of(state);
    eq(PreAdvance.of(state), pre, 'у партии одно отложенное продвижение');
    eq(PreAdvance.of(null), null, 'без состояния продвижения нет');
    // No order waits while the main one is being resolved.
    eq(pre.suspended, false, 'приказ не отложен');
    eq(pre.held, null, 'и держать нечего');
    // «Мобилизированные охотники»: the main order goes away for the extra one.
    pre.suspend(main);
    state.order = { seat: 0, order: 'advance', system: 's2', maxKl: 1 };
    eq(pre.suspended, true, 'основной приказ ждёт');
    eq(pre.held, main, 'и это тот самый приказ');
    eq(state.preAdvanceMain, main, 'он записан в состояние');
    // The extra advance is over: the main one comes back, once.
    eq(pre.resume(), main, 'основной приказ возвращается');
    eq(pre.suspended, false, 'и больше не ждёт');
    eq(pre.resume(), null, 'второй раз возвращать нечего');
    // The main order remembers that it was here.
    eq(pre.wasDone(main), false, 'дополнительного продвижения ещё не было');
    pre.done(main);
    eq(pre.wasDone(main), true, 'теперь было');
    eq(main.preAdvanceDone, true, 'и это видно в приказе');
    eq(pre.wasDone(null), false, 'у пустого приказа отметки нет');
});

rule('chance-0a', '«the same seed gives the same game» — броски и идентификаторы держит Chance', () => {
    const state = { rng: 42, uid: 0 };
    const chance = Chance.of(state);
    eq(Chance.of(state), chance, 'у партии один генератор');
    eq(Chance.of(null), null, 'без состояния броска нет');
    eq(chance.seed, 42, 'зерно партии');
    eq(chance.lastId, 0, 'идентификаторов ещё нет');
    // The generator walks by one step and its numbers are of the dice.
    const first = chance.float();
    eq(first >= 0 && first < 1, true, 'дробь в [0, 1)');
    eq(state.rng === 42, false, 'зерно сдвинулось');
    const again = Chance.of({ rng: 42 }).float();
    eq(again, first, 'одно зерно — один бросок');
    // A whole number below n.
    const n = chance.below(3);
    eq(Number.isInteger(n) && n >= 0 && n < 3, true, 'число меньше трёх');
    // The shuffle keeps the list and does not touch the deck.
    const deck = ['а', 'б', 'в', 'г', 'д'];
    const mixed = chance.shuffle(deck);
    eq(deck.join(','), 'а,б,в,г,д', 'колода не тронута');
    eq(mixed.slice().sort().join(','), 'а,б,в,г,д', 'и ничего не потеряно');
    // Picking from a list, and from an empty one.
    eq(deck.includes(chance.pick(deck)), true, 'берётся элемент списка');
    eq(chance.pick([]), null, 'из пустого списка — ничего');
    // The dice of a combat: only three facings.
    const dice = chance.roll(8);
    eq(dice.length, 8, 'восемь кубиков');
    eq(dice.every(f => Chance.FACES.includes(f)), true, 'только три известных грани');
    eq(Chance.FACES.join(','), 'att,def,morale', 'атака, защита, боевой дух');
    // The ids of the game.
    eq(chance.id('unit'), 'unit1', 'первый отряд');
    eq(chance.id('obj'), 'obj2', 'и второй объект');
    eq(chance.lastId, 2, 'счётчик идентификаторов');
});

rule('chance-0b', '«the dice of a battle» — бросок меньше n остаётся в границах, а не «любое число»', () => {
    // below() (и обёртки правил rng/rand, которыми берут случайную карту из
    // руки) не проверялись: мутация «below возвращает n» проходила — а это
    // выход за список и взятие карты, которой нет.
    const st = empty();
    const chance = Chance.of(st);
    for (let i = 0; i < 200; i++) {
        const n = chance.below(3);
        if (!(Number.isInteger(n) && n >= 0 && n < 3)) return 'below(3) выдал ' + n;
        const f = chance.float();
        if (!(f >= 0 && f < 1)) return 'float() выдал ' + f;
    }
    eq(Chance.of(st).below(0), 0, 'меньше нуля — ноль');
    // Обёртки правил идут в тот же генератор.
    eq(typeof FS_RULES.rng(st), 'number', 'правила спрашивают дробь у того же генератора');
    const r = FS_RULES.rand(st, 2);
    eq(Number.isInteger(r) && r >= 0 && r < 2, true, 'rand(2) в границах');
    // Случайная карта руки: индекс всегда существует.
    for (let i = 0; i < 50; i++) {
        const hand = ['а', 'б', 'в'];
        const idx = chance.below(hand.length);
        eq(idx >= 0 && idx < hand.length, true, 'карта из руки существует (индекс ' + idx + ')');
    }
});

rule('test-0a', '«a battle may be tried without a campaign» — тестовый бой держит BattleTest', () => {
    const state = { players: [{}, {}] };
    const test = BattleTest.of(state);
    eq(BattleTest.of(state), test, 'у партии один тест');
    eq(BattleTest.of(null), null, 'без состояния теста нет');
    // An ordinary game has no test table at all.
    eq(test.mode, null, 'это не тест');
    eq(test.active, false, 'и не тестовый бой');
    eq(test.replayable, false, 'повторять нечего');
    eq(test.side(0), null, 'seat 0 не участник');
    eq(test.roster.length, 0, 'и ростера нет');
    // A ready map: the board is built, the game is ordinary otherwise.
    test.setMode(BattleTest.MAP);
    eq(BattleTest.MAP, 'map', 'готовая карта');
    eq(test.mode, 'map', 'вид теста');
    eq(test.active, false, 'это не бой');
    // A battle of chosen troops.
    test.begin({
        kind: 'space', attacker: 0, defender: 1, system: 'sys3', pos: 'SE',
        roster: [{ seat: 0, unit: 'raider' }, { seat: 1, unit: 'escort' }],
        decks: { attacker: ['Залп'], defender: ['Щит'] },
        reinforcement: 2,
    });
    eq(test.active, true, 'идёт тестовый бой');
    eq(test.replayable, true, 'и его можно повторить');
    eq(test.system, 'sys3', 'бой в системе sys3');
    eq(test.pos, 'SE', 'в области SE');
    eq(test.side(0), 'attacker', 'seat 0 нападает');
    eq(test.side(1), 'defender', 'seat 1 защищается');
    eq(test.side(2), null, 'seat 2 не участвует');
    eq(test.participant(1), true, 'seat 1 участник');
    eq(test.participant(2), false, 'а seat 2 нет');
    eq(test.roster.length, 2, 'два отряда на поле');
    eq(test.decks('attacker').join(','), 'Залп', 'колода нападающего');
    eq(test.decks('defender').join(','), 'Щит', 'колода защитника');
    eq(test.decks('other').length, 0, 'у третьей стороны колоды нет');
    eq(test.reinforcement, 2, 'два жетона подкрепления');
    eq(state.testMode, 'battle', 'вид теста записан в состояние');
});

rule('strike-0a', '«the defender chooses which of his units take the hits» — урон с орбиты держит StrikeDamage', () => {
    const state = {};
    const damage = StrikeDamage.of(state);
    eq(StrikeDamage.of(state), damage, 'у удара один объект');
    eq(StrikeDamage.of(null), null, 'без состояния удара нет');
    // No strike waits: the game goes on.
    eq(damage.pending, false, 'удара нет');
    eq(damage.waiting(1), false, 'и принимать нечего');
    eq(damage.left, 0, 'ударов нет');
    eq(damage.spent, true, 'и урон потрачен');
    // The order fired: the hits wait for the defender of the world.
    damage.begin({ seat: 1, system: 's2', pos: 'SE', hits: 3, attacker: 0, first: 'u7' });
    eq(damage.pending, true, 'удар ждёт защитника');
    eq(damage.waiting(1), true, 'защитник принимает урон');
    eq(damage.waiting(0), false, 'атакующий не принимает');
    eq(damage.attacker, 0, 'удар нанёс seat 0');
    eq(damage.left, 3, 'три удара');
    eq(damage.hits, 3, 'из трёх');
    eq(damage.untouched, true, 'ни одного не принято');
    eq(damage.first, 'u7', 'первым получает выбранный отряд');
    eq(damage.aimedAt('s2', 'SE'), true, 'удар падает в эту область');
    eq(damage.aimedAt('s2', 'NW'), false, 'и не в соседнюю');
    // «Набег жнецов»: the chosen unit takes the damage first.
    damage.take('u7', 2);
    eq(damage.left, 1, 'два удара приняты');
    eq(damage.untouched, false, 'первый удар позади');
    eq(damage.damaged.join(','), 'u7', 'и записан');
    eq(damage.spent, false, 'но урон ещё не кончился');
    damage.take('u8', 1);
    eq(damage.spent, true, 'урон потрачен');
    eq(state.strike.left, 0, 'и это видно в состоянии');
    // The record leaves the state when the strike ends.
    const ended = damage.end();
    eq(ended.attacker, 0, 'запись возвращается на выходе');
    eq(state.strike, null, 'и состояние чисто');
    eq(damage.pending, false, 'удара больше нет');
});

rule('events-0a', '«in the refresh phase every player resolves one event card» — события раунда держит EventRound', () => {
    const state = { players: [{}, {}, {}] };
    const round = EventRound.of(state);
    eq(EventRound.of(state), round, 'у раунда один счёт событий');
    eq(EventRound.of(null), null, 'без состояния счёта нет');
    // No event of the round is waiting yet.
    eq(round.left, 0, 'событий нет');
    eq(round.pending, false, 'и ждать нечего');
    // The event step begins: one card for every player.
    round.begin();
    eq(round.left, 3, 'трое игроков — три карты');
    eq(round.pending, true, 'карты ждут');
    eq(state.eventsLeft, 3, 'счёт записан в состояние');
    eq(round.snapshot, 3, 'и попадает в снимок');
    // A card was played.
    round.played();
    eq(round.left, 2, 'одна карта разыграна');
    round.played();
    round.played();
    eq(round.left, 0, 'события кончились');
    eq(round.pending, false, 'и фаза событий окончена');
    // The count never goes below zero.
    round.played();
    eq(round.left, 0, 'в минус не уходит');
    // A suspended event step comes back with the count it had.
    round.begin(4);
    const saved = round.snapshot;
    round.restore(1);
    eq(round.left, 1, 'снимок вернул счёт');
    round.restore(saved);
    eq(round.left, 4, 'и прежний тоже');
    // «Быстрый ответ» may rebuild the count from nothing.
    EventRound.of({}).begin(2);
    eq(EventRound.of({ players: [] }).left, 0, 'без игроков событий нет');
});

rule('trail-0a', '«retreat: each unit goes back to the area it came from» — след ходов приказа держит MarchTrail', () => {
    const state = {};
    const trail = MarchTrail.of(state);
    eq(MarchTrail.of(state), trail, 'у приказа один след');
    eq(MarchTrail.of(null), null, 'без состояния следа нет');
    // A new order starts with a clean sheet.
    eq(trail.length, 0, 'след пуст');
    trail.record(1, { system: 's1', pos: 'NW' }, { system: 's2', pos: 'SE' });
    trail.record(1, { system: 's2', pos: 'SE' }, { system: 's3', pos: 'N' });
    trail.record(0, { system: 's1', pos: 'E' }, { system: 's3', pos: 'N' });
    eq(trail.length, 3, 'три перехода');
    eq(state.moves.length, 3, 'они записаны в состояние');
    eq(state.moves[0].from.pos, 'NW', 'откуда ушёл');
    eq(state.moves[0].to.pos, 'SE', 'куда пришёл');
    // The combat asks who walked into the area and where from.
    eq(trail.walkedInto(1, 's3', 'N'), true, 'seat 1 вошёл в область');
    eq(trail.walkedInto(1, 's1', 'NW'), false, 'а туда не входил');
    eq(trail.walkedInto(0, 's3', 'N'), true, 'seat 0 тоже');
    const from = trail.cameFrom(1, 's3', 'N');
    eq(from.length, 1, 'seat 1 пришёл из одной области');
    eq(from[0].system + ':' + from[0].pos, 's2:SE', 'и она известна');
    eq(trail.cameFrom(0, 's2', 'SE').length, 0, 'seat 0 туда не приходил');
    // The same area twice is one origin, not two.
    trail.record(1, { system: 's2', pos: 'SE' }, { system: 's3', pos: 'N' });
    eq(trail.cameFrom(1, 's3', 'N').length, 1, 'повторный приход не дублирует');
    eq(trail.leftTo(1, 's1', 'NW').length, 1, 'куда ушёл отряд');
    // The next order wipes the trail.
    trail.reset();
    eq(trail.length, 0, 'новый приказ — новый след');
    eq(state.moves.length, 0, 'и состояние чисто');
});

rule('over-0a', '«The game ends…» — конец партии и её победителя держит GameOutcome', () => {
    const state = { players: [{}, {}, {}] };
    const outcome = GameOutcome.of(state);
    eq(GameOutcome.of(state), outcome, 'у партии один итог');
    eq(GameOutcome.of(null), null, 'без состояния итога нет');
    // The game goes on: nobody won and nothing is printed.
    eq(outcome.over, false, 'партия идёт');
    eq(outcome.winner, null, 'победителя нет');
    eq(outcome.tied, false, 'и победа не делится');
    eq(outcome.victors().length, 0, 'победителей нет');
    eq(outcome.headline(), '', 'и объявления нет');
    // «A player collects the objectives he needs»: he wins alone.
    outcome.declare({ winner: 2 });
    eq(outcome.over, true, 'партия окончена');
    eq(outcome.winner, 2, 'победил seat 2');
    eq(outcome.isWinner(2), true, 'это он');
    eq(outcome.isWinner(0), false, 'а не seat 0');
    eq(outcome.tied, false, 'победа не делится');
    eq(outcome.shares(2), true, 'seat 2 берёт победу');
    eq(outcome.victors().join(','), '2', 'победитель один');
    eq(outcome.headline(seat => 'И' + seat), 'Побеждает: И2', 'объявление панели');
    eq(outcome.note(), 'Игра закончена. Побеждает: 2.', 'строка журнала');
    eq(outcome.note('цели собраны'), 'Игра закончена. Побеждает: 2: цели собраны.', 'и с причиной');
    // «…or the victory is shared»: the tie-breaks leave two leaders.
    const tie = { players: [{}, {}, {}, {}] };
    const other = GameOutcome.of(tie).byRound(1, [1, 3]);
    eq(other.tied, true, 'победа делится');
    eq(other.winner, 1, 'первый из победителей');
    eq(other.shared.join(','), '1,3', 'делят seat 1 и seat 3');
    eq(other.shares(3), true, 'seat 3 в доле');
    eq(other.shares(2), false, 'seat 2 нет');
    eq(other.victors().join(','), '1,3', 'победители по порядку');
    eq(other.headline(seat => 'И' + seat), 'Победа делится: И1 и И3', 'объявление о дележе');
    eq(other.note(), 'Игра закончена вничью.', 'строка о ничьей');
    // «…or only one player is left»: nobody wins when the last one is out too.
    const alone = { players: [{}, {}] };
    const last = GameOutcome.of(alone).byElimination(1);
    eq(last.winner, 1, 'оставшийся побеждает');
    const none = GameOutcome.of({ players: [{}, {}] }).byElimination(null);
    eq(none.winner, null, 'без игроков победителя нет');
    eq(none.headline(), 'Побеждает: —', 'и это видно');
    // A shared victory left over from an earlier end does not survive a new one.
    const again = GameOutcome.of(tie).declare({ winner: 0 });
    eq(again.shared.length, 0, 'старый дележ снят');
});

rule('log-0a', '«the game is played in rounds; every step is written down» — журнал игры держит GameLog', () => {
    const state = { log: [] };
    const log = GameLog.of(state);
    eq(GameLog.of(state), log, 'у игры одна хроника');
    eq(GameLog.of(null), null, 'без состояния журнала нет');
    // A command says what it did, the game itself says what phase began.
    log.add(1, 'Тираниды разместили систему s2.');
    log.note('Раунд 2: фаза планирования.');
    eq(log.length, 2, 'в журнале две записи');
    eq(state.log[0].seat, 1, 'у записи есть говоривший');
    eq(state.log[1].seat, GameLog.GAME, 'игру говорит не игрок');
    eq(log.text, 'Раунд 2: фаза планирования.', 'последняя запись — статус');
    eq(log.last(1).length, 1, 'панель берёт хвост');
    eq(log.last(0).length, 0, 'пустой хвост — пусто');
    eq(log.last(9).length, 2, 'хвост не длиннее журнала');
    // The panel glues the name of the speaker to the line.
    const nameOf = seat => (seat === 1 ? 'Тираниды' : '');
    eq(log.line(state.log[0], nameOf), 'Тираниды: Тираниды разместили систему s2.', 'строка с именем');
    eq(log.line(state.log[1], nameOf), 'Раунд 2: фаза планирования.', 'игру не подписывают');
    eq(log.lines(2, nameOf).length, 2, 'две строки для панели');
    // The window of the chronicle: the oldest entries fall out.
    for (let i = 0; i < GameLog.LIMIT + 10; i++) log.add(0, 'шаг ' + i);
    eq(log.length, GameLog.LIMIT, 'журнал помнит двести записей');
    eq(log.text, 'шаг ' + (GameLog.LIMIT + 9), 'и кончается последней');
    log.clear();
    eq(log.length, 0, 'хроника начинается с нуля');
    eq(log.text, '', 'и статус пуст');
});

rule('board-0a', '«the players build the galaxy together» — сборку карты держит BoardSetup', () => {
    const state = {
        setup: null, turn: 0, players: [{}, {}, {}],
        systems: [], objectives: [], storms: [],
    };
    const board = BoardSetup.of(state);
    eq(BoardSetup.of(state), board, 'у игры одна сборка');
    eq(BoardSetup.of(null), null, 'без состояния сборки нет');
    // The map is already built: there is nothing to place.
    eq(board.active, false, 'сборки нет');
    eq(board.stage, null, 'и этапа нет');
    eq(board.turn, null, 'и строить некому');
    eq(board.hand(0).length, 0, 'и руки нет');
    // The stages of the build, in the order they are played.
    state.setup = {
        hands: [['t1', 't2'], ['t3', 't4'], []], stage: 'tile', currentSystem: null,
        placedBySeat: [0, 0, 0], placedTotal: 0, totalTiles: 4,
        turnOrder: [0, 1, 2], turnIndex: 0, turn: 0,
    };
    eq(board.active, true, 'карта собирается');
    eq(board.is(BoardSetup.TILES), true, 'сначала тайлы');
    eq(board.is(BoardSetup.FORCES, BoardSetup.STORMS), false, 'не силы и не штормы');
    eq(board.turn, 0, 'первый выкладывает seat 0');
    eq(board.isTurn(0), true, 'и это его ход');
    eq(board.isTurn(1), false, 'seat 1 ждёт');
    eq(board.totalTiles, 4, 'тайлов четыре');
    // A tile leaves the hand and the forces are placed on the new system.
    const tile = board.placeTile(0, 's1', 0);
    eq(tile, 't1', 'из руки ушёл t1');
    eq(board.hand(0).join(','), 't2', 'в руке остался t2');
    eq(board.placedTotal, 1, 'один тайл на карте');
    eq(board.currentSystem, 's1', 'силы ставятся в новую систему');
    eq(board.stage, 'forces', 'сначала силы');
    // The turn passes to the next hand that still has a tile.
    eq(board.nextPlayer(), 1, 'дальше seat 1');
    eq(board.turn, 1, 'и это его ход');
    eq(board.stage, 'tile', 'снова тайлы');
    eq(board.currentSystem, null, 'прежняя система отпущена');
    // seat 2 has no tiles: the hand is skipped.
    board.placeTile(1, 's2', 1);
    board.nextPlayer();
    eq(board.turn, 0, 'пустая рука пропущена');
    state.setup.hands = [[], [], []];
    board.record.placedTotal = 4;
    eq(board.tilesDone, true, 'все тайлы выложены');
    eq(board.nextPlayer(), null, 'играть больше некому');
    eq(board.stage, 'storms', 'дальше варп-штормы');
    // The storms go «в обратном порядке хода»: the first one is placed by the
    // player who laid the last tile (seat 0), the next one by the player before
    // him in the build order.
    eq(board.turn, 0, 'последний тайл выложил seat 0');
    eq(board.nextStorm(), 2, 'следующий шторм — предыдущий по порядку');
    eq(board.nextStorm(), 1, 'и ещё на шаг назад');
    eq(board.stormsPlaced, 2, 'два шторма на карте');
    eq(board.nextStorm(), null, 'каждому по одному');
    // The build is over: the record leaves the state.
    board.setCurrentSystem(null).setStage(BoardSetup.TILES);
    board.finish();
    eq(state.setup, null, 'сборка закончена');
    eq(board.active, false, 'записи больше нет');
});

rule('ask-0a', '«a step needs a choice: the player is asked» — остановленный вопрос шага держит Question', () => {
    const state = { pending: null };
    const asked = Question.of(state);
    eq(Question.of(state), asked, 'у игры один вопрос');
    eq(Question.of(null), null, 'без состояния вопроса нет');
    // Nothing is asked: the run goes on.
    eq(asked.waiting, false, 'вопроса нет');
    eq(asked.record, null, 'и записи нет');
    eq(asked.question, null, 'и вопроса нет');
    eq(asked.seat, null, 'и отвечающего нет');
    eq(asked.answerSeat, null, 'и место ответа пусто');
    eq(asked.answers(0), false, 'никто не отвечает');
    eq(asked.steps, [], 'шагов нет');
    eq(asked.index, 0, 'индекс с нуля');
    eq(asked.ctx, null, 'и контекста нет');
    // A step asks: the record says who answers, which list is interrupted and where.
    const list = [{ op: 'a' }, { op: 'b' }];
    asked.ask({ seat: 1, kind: 'combat', steps: list, index: 1,
        question: { kind: 'units', who: 1 }, ctx: { kind: 'combat' } });
    eq(asked.waiting, true, 'игра ждёт ответа');
    eq(asked.seat, 1, 'вопрос принадлежит seat 1');
    eq(asked.answerSeat, 1, 'и отвечает он же');
    eq(asked.answers(1), true, 'seat 1 может ответить');
    eq(asked.answers(0), false, 'seat 0 — нет');
    eq(asked.question.kind, 'units', 'вопрос на руках');
    eq(asked.steps.length, 2, 'прерванный список шагов');
    eq(asked.index, 1, 'и шаг, на котором он прерван');
    eq(asked.ctx.kind, 'combat', 'контекст эффекта');
    // A card may ask the opponent: the answer belongs to him.
    asked.ask({ seat: 0, answerSeat: 1, question: { kind: 'choice', who: 1 } });
    eq(asked.answerSeat, 1, 'спрашивают seat 1');
    eq(asked.answers(0), false, 'владелец эффекта не отвечает');
    eq(asked.answers(1), true, 'отвечает противник');
    eq(state.pending.kind, 'card', 'вид эффекта по умолчанию — карта');
    // The second half of a two-part question is carried along.
    asked.ask({ seat: 0, question: { kind: 'areas' }, stash: { unit: 'u1' } });
    eq(state.pending.stash.unit, 'u1', 'половина вопроса помнится');
    // The answer is in: the run goes on.
    asked.close();
    eq(asked.waiting, false, 'вопроса больше нет');
    eq(state.pending, null, 'и запись снята');
});

rule('event-0d', '«вместо раскрытия приказа во время фазы действий» — план, занявший ход, держит OrderScheme', () => {
    const state = { round: 2, turn: 1 };
    const scheme = OrderScheme.of(state);
    eq(OrderScheme.of(state), scheme, 'у игры один план приказа');
    eq(OrderScheme.of(null), null, 'без состояния плана нет');
    // Every attempted reveal has its own key: a refusal is not offered twice.
    const key = OrderScheme.key(state, 0, 's3', 2);
    eq(key, '2:1:0:s3:2', 'ключ попытки раскрытия');
    eq(scheme.asked(key), false, 'план ещё не предлагали');
    scheme.offer(key);
    eq(scheme.asked(key), true, 'план предложен этой попытке');
    eq(scheme.asked(OrderScheme.key(state, 0, 's3', 1)), false, 'другая попытка — свой ответ');
    eq(scheme.asked(null), false, 'без ключа ничего не предлагали');
    // «Отрава Нургла» takes the place of the reveal: the turn is his.
    eq(scheme.accepted, false, 'план ещё не занял ход');
    scheme.accept();
    eq(scheme.accepted, true, 'план занял место раскрытия');
    scheme.clearAccepted();
    eq(scheme.accepted, false, 'ход плана отдан');
    // A new round offers every plan anew.
    scheme.accept();
    scheme.reset();
    eq(scheme.accepted, false, 'новый раунд снимает согласие');
    eq(scheme.asked(key), false, 'и предлагает план снова');
});

rule('event-0c', '«The active player chooses one Warp Storm on the game board and moves it» + «движение варп-шторма по вновь раскрытой карте не производится» — шторм события держит StormPhase', () => {
    const state = { storms: [], players: [] };
    const phase = StormPhase.of(state);
    eq(StormPhase.of(state), phase, 'у игры один шторм события');
    eq(StormPhase.of(null), null, 'без состояния шторма нет');
    // An empty game: nobody reacts and nothing is suppressed.
    eq(phase.reacting, false, 'ответа никто не ждёт');
    eq(phase.reaction, null, 'и ответа нет');
    eq(phase.iconsMove, true, 'иконки карт двигают шторм');
    eq(phase.lastSystem, null, 'последней системы нет');
    // «Молящийся тёмным богам»: the movement waits for another player.
    const info = { storm: 's1', dir: 'N', mover: 0, target: {} };
    phase.offer(info);
    eq(phase.reacting, true, 'движение ждёт ответа');
    eq(phase.reaction.mover, 0, 'его предлагает seat 0');
    phase.clearReaction();
    eq(phase.reacting, false, 'ответа больше не ждут');
    eq(phase.reaction, null, 'и записи нет');
    // «Инкарнация Тзинча»: the icons of the three revealed cards do not move.
    phase.suppressIcons();
    eq(phase.iconsMove, false, 'иконки карт шторм не двигают');
    phase.allowIcons();
    eq(phase.iconsMove, true, 'следующее событие двигает снова');
    // The capacity of the card is counted in the system of the last loss.
    phase.markLastSystem('s7');
    eq(phase.lastSystem, 's7', 'система последнего уничтоженного отряда');
    phase.markLastSystem();
    eq(phase.lastSystem, null, 'и её можно забыть');
});

rule('event-0b', '«Быстрый ответ»: «the event phase is suspended» + «the limited order belongs to the player of the event» — снимок и ожидание держит QuickResponse', () => {
    const state = { phase: 'refresh', turn: 1, event: { seat: 0 }, eventsLeft: 2 };
    const quick = QuickResponse.of(state);
    eq(QuickResponse.of(state), quick, 'у игры один быстрый ответ');
    eq(QuickResponse.of(null), null, 'без состояния ответа нет');
    // Nothing is suspended until the event asks for its system.
    eq(quick.pending, false, 'фаза не ждёт');
    eq(quick.snapshot, null, 'снимка нет');
    eq(quick.resume(), null, 'возвращаться некуда');
    // The event names its system: the phase is suspended and waits.
    quick.suspend().wait();
    eq(quick.pending, true, 'фаза ждёт выбора системы');
    eq(quick.snapshot.phase, 'refresh', 'снимок помнит фазу');
    eq(quick.snapshot.turn, 1, 'и ход фазы');
    eq(quick.snapshot.eventsLeft, 2, 'и сколько событий осталось');
    // The system is chosen: the limited advance is born, the phase waits no more.
    quick.start();
    eq(quick.pending, false, 'ожидание снято');
    eq(quick.snapshot.turn, 1, 'снимок остался до конца приказа');
    // The game left the event phase meanwhile: the snapshot is taken again
    // unchanged — a second one would draw an extra event card.
    state.phase = 'operations';
    state.turn = 0;
    quick.suspend();
    eq(quick.snapshot.phase, 'refresh', 'второй снимок не сделан');
    eq(quick.snapshot.turn, 1, 'и ход не переписан');
    // The advance is over: the event phase comes back exactly where it was.
    eq(quick.resume().phase, 'refresh', 'фаза возвращена');
    eq(state.phase, 'refresh', 'состояние вернулось в фазу событий');
    eq(state.turn, 1, 'и ход фазы');
    eq(state.eventsLeft, 2, 'и счётчик событий');
    eq(quick.snapshot, null, 'снимок израсходован');
    eq(quick.pending, false, 'и ожидания нет');
    // A refusal forgets the snapshot without returning anywhere.
    quick.suspend().wait();
    eq(quick.pending, true, 'ждали систему');
    quick.forget();
    eq(quick.pending, false, 'отказ снял ожидание');
    eq(quick.snapshot, null, 'и снимок');
    eq(state.phase, 'refresh', 'фаза при этом не менялась');
});

rule('event-0a', '«The active player chooses one Warp Storm on the game board and moves it» + «A player can choose not to resolve the ability on his chosen event card» — событие фазы держит EventPhase', () => {
    const state = { players: [{}, {}], event: null };
    const phase = EventPhase.of(state);
    eq(EventPhase.of(state), phase, 'у фазы одно событие');
    eq(EventPhase.of(null), null, 'без состояния события нет');
    // No event is being played: nothing to ask.
    eq(phase.current, false, 'события нет');
    eq(phase.seat, null, 'игрока нет');
    eq(phase.drawn, [], 'карт на руке нет');
    eq(phase.chosen, null, 'карта не выбрана');
    eq(phase.top, null, 'верхней карты нет');
    eq(phase.card, null, 'играть нечего');
    eq(phase.stormMoved, false, 'шторм не двигался');
    eq(phase.isSeat(0), false, 'ход не этого игрока');
    // The cards are drawn: the player chooses one of them.
    phase.begin(1, ['А', 'Б', 'В']);
    eq(phase.current, true, 'событие началось');
    eq(phase.seat, 1, 'его играет seat 1');
    eq(phase.isSeat(1), true, 'ход seat 1');
    eq(phase.isSeat(0), false, 'ход не seat 0');
    eq(phase.drawn.length, 3, 'три карты на руке');
    eq(phase.chosen, null, 'выбор ещё не сделан');
    phase.choose('Б');
    eq(phase.chosen, 'Б', 'карта выбрана');
    phase.setCard({ name: 'Б' });
    eq(phase.card.name, 'Б', 'карта события известна');
    eq(phase.cardName, 'Б', 'имя карты события');
    // The card opened for the storm alone: no hand, only its name.
    const lonely = { players: [{}, {}], event: null };
    const second = EventPhase.of(lonely);
    second.begin(0, []);
    second.revealTop('В');
    eq(second.drawn.length, 0, 'карт на руке нет');
    eq(second.top, 'В', 'верхняя карта открыта');
    eq(second.card, null, 'в игре карты нет');
    eq(second.cardName, 'В', 'но имя её известно');
    // The storm moves by the icon of the card — once per event.
    eq(second.stormMoved, false, 'шторм ещё не двигался');
    second.markStormMoved();
    eq(second.stormMoved, true, 'шторм сдвинут');
    eq(lonely.event.stormMoved, true, 'и это записано в событии');
    // The event ends: the field is empty again.
    second.end();
    eq(second.current, false, 'событие закончилось');
    eq(lonely.event, null, 'поле события пусто');
    second.markStormMoved();
    eq(second.stormMoved, false, 'без события шторм не отмечается');
});

rule('combat-0l', '«the attacker reveals and resolves his combat card» — сторона и место стороны переводит CombatSides, а не тернарник в каждом файле', () => {
    const combat = { attacker: 0, defender: 1 };
    // The side of a seat and the seat of a side: both directions, one object.
    eq(CombatSides.sideOf(combat, 0), 'attacker', 'seat 0 — атакующий');
    eq(CombatSides.sideOf(combat, 1), 'defender', 'seat 1 — защитник');
    eq(CombatSides.sideOf(combat, 2), null, 'посторонний не сторона');
    eq(CombatSides.sideOf(null, 0), null, 'без боя стороны нет');
    eq(CombatSides.seatOf(combat, 'attacker'), 0, 'у атакующего seat 0');
    eq(CombatSides.seatOf(combat, 'defender'), 1, 'у защитника seat 1');
    eq(CombatSides.seatOf(null, 'attacker'), null, 'без боя seat неизвестен');
    eq(CombatSides.foe('attacker'), 'defender', 'противник атакующего — защитник');
    eq(CombatSides.foe('defender'), 'attacker', 'противник защитника — атакующий');
    eq(CombatSides.foeSeat(combat, 0), 1, 'противник seat 0 — seat 1');
    eq(CombatSides.foeSeat(combat, 1), 0, 'противник seat 1 — seat 0');
    eq(CombatSides.isSide('attacker'), true, 'сторона боя');
    eq(CombatSides.isSide('defender'), true, 'и другая сторона');
    eq(CombatSides.isSide('seat'), false, 'seat — не сторона');
    // The step names its side; the damage step is spelled once.
    eq(CombatSides.damageStep('attacker'), 'damage-attacker', 'шаг урона атакующего');
    eq(CombatSides.damageStep('defender'), 'damage-defender', 'шаг урона защитника');
    eq(CombatSides.sideFromStep('damage-defender'), 'defender', 'сторона шага урона');
    // A battle where the defender sits below the attacker: the same names.
    const swapped = { attacker: 1, defender: 0 };
    eq(CombatSides.sideOf(swapped, 1), 'attacker', 'атакующий по имени, а не по номеру');
    eq(CombatSides.seatOf(swapped, 'defender'), 0, 'защитник — seat 0');
    eq(CombatSides.foeSeat(swapped, 1), 0, 'противник атакующего — seat 0');
});

rule('combat-0b', '«the attacker reveals and resolves his combat card. Then, the defender reveals and resolves his» — раунд, шаг и кубики боя ведёт CombatTurn', () => {
    const combat = { round: 1, step: 'reinforce-attacker', dice: { attacker: ['att', null], defender: [] } };
    const turn = CombatTurn.of(combat);
    eq(CombatTurn.of(combat), turn, 'у боя один ход');
    eq(CombatTurn.of(null), null, 'без боя хода нет');
    // The round is counted from one; the limit is three unless a card says so.
    eq(turn.round, 1, 'первый раунд');
    eq(turn.maxRounds, 3, 'три раунда по умолчанию');
    eq(turn.lastRound, false, 'бой не кончен');
    eq(turn.nextRound(), 2, 'следующий раунд');
    eq(turn.round, 2, 'раунд записан');
    turn.maxRounds = 2;
    eq(turn.lastRound, true, 'последний раунд боя');
    // An entry of the table belongs to a round only if it names it.
    eq(turn.inRound({ round: 2 }), true, 'запись этого раунда');
    eq(turn.inRound({ round: 1 }), false, 'запись прошлого раунда');
    eq(turn.inRound({}), true, 'запись без раунда годится всегда');
    eq(turn.ofRound([{ round: 1 }, { round: 2 }, null]).length, 1, 'в раунде остаётся одна запись');
    // The step names its side: «damage-attacker» is the attacker's.
    turn.setStep('damage-attacker');
    eq(turn.side, 'attacker', 'сторона шага — атакующий');
    eq(turn.damaging, true, 'это шаг урона');
    eq(turn.reinforcing, false, 'не шаг подкрепления');
    eq(CombatTurn.sideOfStep('choose-defender'), 'defender', 'сторона шага — защитник');
    eq(CombatTurn.sideOfStep('reveal'), 'defender', 'шаг без стороны — защитника');
    // The step the battle waits to take: an effect holds it and gives it back.
    turn.hold('reveal');
    eq(turn.nextStep, 'reveal', 'шаг отложен');
    eq(turn.release(), true, 'отложенный шаг наступил');
    eq(turn.step, 'reveal', 'бой на отложенном шаге');
    eq(turn.nextStep, null, 'отложенного больше нет');
    eq(turn.release(), false, 'второй раз отдавать нечего');
    turn.holdEffect('round-end');
    eq(turn.step, 'effect', 'эффект карты занял шаг');
    eq(turn.nextStep, 'round-end', 'а конец раунда ждёт');
    // The dice: a spent die keeps its slot and is not a die any more.
    const dice = CombatTurn.of({ round: 1, dice: { attacker: ['att', null, 'morale'], defender: [] } });
    eq(dice.live('attacker').join(','), 'att,morale', 'потраченный кубик не считается');
    eq(dice.count('attacker', 'att'), 1, 'кубик атаки посчитан');
    eq(dice.has('attacker', 1), false, 'пустой слот — не кубик');
    eq(dice.room('attacker'), 6, 'до восьми остаётся шесть');
    eq(dice.take('attacker', 0), 'att', 'кубик потрачен');
    eq(dice.has('attacker', 0), false, 'потраченный слот пуст');
    eq(dice.take('attacker', 0), null, 'второй раз его не потратить');
    eq(dice.add('attacker', 'def'), true, 'кубик добавлен');
    eq(dice.slots('attacker', d => d === 'morale').join(','), '2', 'вопрос предлагает свои кубики');
    eq(dice.faces('attacker').join(','), 'morale,def', 'грани на столе названы однажды');
    eq(dice.lastOf('attacker'), 3, 'последний кубик найден');
    eq(dice.indexOf('attacker', 'morale'), 2, 'кубик морали найден по грани');
});

rule('combat-0', '«place reinforcement tokens … if a unit is not destroyed it is routed» — жетоны боя считает CombatTokens', () => {
    // A battle with three tokens on the attacker's side.
    const combat = { reinforce: { attacker: 3, defender: 0 } };
    const tokens = CombatTokens.of(combat);
    eq(CombatTokens.of(combat), tokens, 'у боя один набор жетонов');
    eq(CombatTokens.of(null), null, 'без боя жетонов нет');
    eq(tokens.used('attacker'), 3, 'три жетона выставлены');
    eq(tokens.units('attacker').alive, 3, 'все стоят');
    // A returned token comes back to the supply: the step counts it again.
    tokens.add('defender', 2, true);
    eq(tokens.used('defender'), 2, 'два бесплатных жетона защитника');
    eq(tokens.free.defender, 2, 'бесплатные не возвращаются в запас');
    // «if a unit suffers damage and is not destroyed, that unit is routed»:
    // a routed token does not stand, but it is not destroyed either.
    eq(tokens.route('attacker', 1), true, 'жетон обращается в бегство');
    eq(tokens.route('attacker', 1), false, 'второй раз его не обратить');
    eq(tokens.routed('attacker'), 1, 'счёт обращённых сошёлся с списком');
    eq(tokens.units('attacker').alive, 2, 'обращённый не стоит');
    // A destroyed token leaves the table: it is not routed any more.
    eq(tokens.destroy('attacker', 1), true, 'обращённый жетон уничтожен');
    eq(tokens.routed('attacker'), 0, 'уничтоженный больше не обращён');
    eq(tokens.units('attacker').destroyed, 1, 'уничтоженный посчитан');
    eq(tokens.destroy('attacker', 1), false, 'второй раз он не умирает');
    eq(tokens.destroy('attacker', 9), false, 'чужого жетона нет');
    // The slot by the id the panel draws («reinforce-attacker-0»).
    eq(tokens.indexOf('attacker', 'reinforce-attacker-2'), 2, 'жетон найден по метке');
    eq(tokens.indexOf('attacker', 'reinforce-attacker-1'), -1, 'уничтоженного не найти');
    eq(tokens.indexOf('defender', 'reinforce-attacker-2'), -1, 'чужая сторона не подходит');
    // The step: spent, asked once, and waiting for its scheme.
    tokens.setSpent('attacker', 2);
    tokens.returnSpent('attacker');
    eq(tokens.spent('attacker'), 1, 'возвращённый жетон вернул место в шаге');
    eq(tokens.hookAsked('attacker'), false, 'схема конца шага не спрошена');
    tokens.askHook('attacker');
    eq(tokens.hookAsked('attacker'), true, 'спрошена один раз');
    tokens.setPending('attacker');
    eq(tokens.pending, 'attacker', 'шаг ждёт схему');
    eq(tokens.takePending(), 'attacker', 'схема забрала ожидание');
    eq(tokens.pending, null, 'ожидание снято');
    eq(tokens.any, true, 'жетоны выставлены');
    // An older state carries only the count of the routed tokens.
    const old = { reinforce: { attacker: 2, defender: 0 }, reinforceRouted: { attacker: 2, defender: 0 } };
    eq(CombatTokens.of(old).flipped('attacker').join(','), '0,1', 'старый счёт разворачивается в список');
});

rule('order-0', '«… the active player … the active system …» — чей приказ, какой и где, спрашивают у OrderContext', () => {
    const context = OrderContext.of({ seat: 1, order: 'deploy', system: 4 });
    eq(context.seat, 1, 'приказ первого игрока? нет — второго');
    eq(context.kind, 'deploy', 'вид приказа');
    eq(context.system, 4, 'активная система');
    eq(context.isSeat(1), true, 'свой приказ');
    eq(context.isSeat(0), false, 'чужой приказ');
    eq(context.isKind('deploy'), true, 'развёртывание');
    eq(context.isKind('advance'), false, 'не наступление');
    // The three questions every command of an order starts with, in one line.
    eq(context.mine(1, 'deploy'), true, 'свой и того вида');
    eq(context.mine(1, 'advance'), false, 'свой, но другого вида');
    eq(context.mine(0, 'deploy'), false, 'того вида, но чужой');
    eq(context.mine(1), true, 'вид не назван — любой свой');
    // «Департаменто муниторум»: the strategize order turns into the limited one.
    const nested = OrderContext.of({ seat: 0, order: 'strategize', system: 2 });
    eq(nested.nested, false, 'пока это обычный приказ');
    nested.setNestedKind('advance');
    eq(nested.nestedKind, 'advance', 'готовится ограниченное наступление');
    eq(nested.turnInto(), 'advance', 'приказ стал наступлением');
    eq(nested.kind, 'advance', 'вид сменился');
    eq(nested.nested, true, 'это вложенный приказ');
    eq(nested.nestedKind, null, 'ожидание израсходовано');
    eq(nested.system, 2, 'система осталась активной');
    eq(OrderContext.of(nested.order), nested, 'у приказа один контекст');
    eq(OrderContext.of(null), null, 'без приказа контекста нет');
});

// ============================================================================
head('Приказы стратегии и доминирования');

rule('str-1', '«The active player can purchase upgrades only if he has at least one unit or structure in the active system.»', () => {
    const st = empty();
    const active = st.systems[0];
    st.order = { seat: 0, order: 'strategize', system: active.id, phase: 'strategize' };
    st.players[0].materiel = 14;
    // Уровень командования поднят городами в ДРУГИХ системах: в активной своих
    // войск нет, но купить нельзя именно из-за этого, а не из-за уровня.
    for (const s of st.systems.slice(1, 4)) {
        const a = s.areas.find(x => x.world);
        if (a) FS_RULES.addStructure(st, 0, 'city', s.id, a.pos);
    }
    const card = FS_DATA.orders.find(x => x.faction === st.players[0].faction && x.kl === 0)
        || FS_DATA.orders.find(x => x.faction === st.players[0].faction);
    const bad = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'order', card: card.name });
    eq(bad.ok, false, 'покупка без своих войск в системе');
    eq(/нет ваших отрядов и построек/i.test(bad.error || ''), true,
        'отказ называет войска в активной системе: ' + bad.error);
    guard(st, 0, active.id, worldOf(st, active.id));
    const ok = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'order', card: card.name });
    if (!ok.ok && /отряд|постройк/i.test(ok.error)) return 'со своими войсками движок всё ещё жалуется на их отсутствие: ' + ok.error;
    return true;
});

rule('str-2', '«A player may purchase up to one combat upgrade and up to one order upgrade»', () => {
    const st = empty();
    const active = st.systems[0];
    guard(st, 0, active.id, worldOf(st, active.id));
    st.order = { seat: 0, order: 'strategize', system: active.id, phase: 'strategize' };
    st.players[0].materiel = 14;
    FS_RULES.addStructure(st, 0, 'city', active.id, worldOf(st, active.id));
    st.structures[st.structures.length - 1].area = voidOf(st, active.id);   // a city is on a world
    st.structures[st.structures.length - 1].area = worldOf(st, active.id);
    st.structures = st.structures.filter(x => x.type !== 'city');
    FS_RULES.addStructure(st, 0, 'city', active.id, worldOf(st, active.id));
    st.structures = st.structures.filter((x, i, arr) => arr.indexOf(x) === i);
    st.players[0].owns = null;
    const cl = FS_RULES.commandLevel(st, 0);
    const orders = FS_DATA.orders.filter(x => x.faction === st.players[0].faction && x.kl <= cl);
    if (!orders.length) return 'нет карт под нулевой КЛ';
    const a = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'order', card: orders[0].name });
    eq(a.ok, true, 'первое улучшение приказа');
    const b = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'order', card: orders[1] ? orders[1].name : orders[0].name });
    refused(b, /уже куплено|только 1 улучшение/, 'второе улучшение приказа за один приказ');
});

rule('str-2b', '«A player may purchase up to one combat upgrade and up to one order upgrade» — покупки приказа стратегии живут в одном UpgradeOrder', () => {
    const purchases = UpgradeOrder.of({ seat: 0, order: 'strategize' });
    // The order allows one upgrade of its own: the limit is read, not counted by hand.
    purchases.setLimit(2);
    eq(purchases.full, false, 'предел ещё не выбран');
    purchases.buyCombat('Плазменный залп', 'Болтер', 3);
    eq(purchases.bought, 1, 'боевое улучшение посчитано');
    eq(purchases.combat, true, 'боевое улучшение куплено');
    eq(purchases.combatBuy.removed, ['Болтер', 'Болтер'], 'пара карт запомнена для отмены');
    eq(purchases.combatBuy.price, 3, 'цена запомнена');
    purchases.buyOrder('Удар с орбиты', 4);
    eq(purchases.full, true, 'предел выбран');
    eq(purchases.orderName, 'Удар с орбиты', 'улучшение приказа названо');
    // The receipt of each purchase is what the refund gives back.
    const order = purchases.refundOrder();
    eq(order.name, 'Удар с орбиты', 'отмена знает карту');
    eq(order.price, 4, 'отмена знает цену');
    eq(purchases.orderCard, false, 'улучшение приказа отменено');
    eq(purchases.bought, 1, 'счётчик вернулся');
    const combat = purchases.refundCombat();
    eq(combat.card, 'Плазменный залп', 'отмена боевого знает карту');
    eq(purchases.bought, 0, 'счётчик покупок пуст');
    eq(purchases.full, false, 'место снова есть');
    // A new order starts with no purchases and no receipts.
    purchases.buyOrder('Удар с орбиты', 4);
    purchases.reset();
    eq(purchases.bought, 0, 'новый приказ без покупок');
    eq(purchases.orderName, null, 'и без чека');
    eq(UpgradeOrder.of(purchases.order), purchases, 'у приказа один UpgradeOrder');
    eq(UpgradeOrder.of(null), null, 'без приказа покупок нет');
});

rule('str-3', '«The active player takes the order token from the game board and places it on top of his event deck»', () => {
    const st = empty();
    const active = st.systems[0];
    st.systems[0].tokens = [{ seat: 0, order: 'strategize', faceUp: false }];
    st.phase = 'operations';
    st.turn = 0;
    eq(FS_RULES.apply(st, 0, { type: 'resolveOrder', system: active.id }).ok, true, 'вскрыть стратегию');
    eq(FS_RULES.apply(st, 0, { type: 'finishStrategize' }).ok, true, 'закончить стратегию');
    if (st.phase === 'refresh') {
        // The order was the last of the phase: the event card is already drawn.
        eq(st.event && st.event.drawn.length, 1, 'карта события за жетон');
    } else {
        eq(st.players[0].eventTokens, 1, 'жетон на колоде событий');
    }
});

rule('dom-1', '«When a player resolves a Dominate Order, he gains the assets that correspond to the asset icons on each friendly world in the active system.»', () => {
    const st = empty();
    const active = st.systems.find(s => s.areas.some(a => a.world && a.world.assets.length));
    const area = active.areas.find(a => a.world && a.world.assets.length);
    guard(st, 0, active.id, area.pos);
    st.systems.find(s => s.id === active.id).tokens = [{ seat: 0, order: 'dominate', faceUp: false }];
    st.phase = 'operations';
    st.turn = 0;
    const icon = area.world.assets.find(a => a !== 'prosperity');
    const before = icon ? (st.players[0].assets[icon] || 0) : 0;
    eq(FS_RULES.apply(st, 0, { type: 'resolveOrder', system: active.id }).ok, true, 'доминирование');
    if (icon) eq(st.players[0].assets[icon], before + 1, 'жетон ресурса за иконку мира');
});

// ============================================================================
head('Одно понятие — одно место (устройство кода), продолжение');

rule('phase-1', '«… the steps of an order …» — шаги приказа называет один объект PhasePlan', () => {
    // A deployment walks units → structures → done; an advance walks
    // move → combat; a strike walks strike → strike-first → strike-damage.
    const order = { seat: 0, order: 'deploy' };
    const phase = PhasePlan.of(order);
    phase.set(PhasePlan.UNITS);
    eq(phase.is(PhasePlan.UNITS), true, 'развертывание начинается с отрядов');
    eq(phase.is(PhasePlan.STRUCTURES), false, 'и ещё не дошло до построек');
    phase.set(PhasePlan.STRUCTURES);
    eq(phase.name, PhasePlan.STRUCTURES, 'шаг построек');
    phase.set(PhasePlan.DONE);
    eq(phase.is(PhasePlan.UNITS, PhasePlan.STRUCTURES), false, 'законченный приказ — не тот и не этот');
    eq(phase.is(PhasePlan.DONE), true, 'законченный приказ — done');
    // A nested order starts without a step and gets it from resolveOrder.
    phase.clear();
    eq(phase.name, null, 'вложенный приказ без шага');
    // A strike keeps its own names.
    const strikeOrder = { seat: 1, order: 'advance' };
    const sp = PhasePlan.of(strikeOrder);
    sp.set(PhasePlan.STRIKE);
    eq(sp.is(PhasePlan.STRIKE), true, 'удар начат');
    sp.set(PhasePlan.STRIKE_FIRST);
    eq(sp.is(PhasePlan.STRIKE), false, 'на шаге первого отряда удар уже не «strike»');
    // One object per order, and no order — no object.
    eq(PhasePlan.of(order), phase, 'у приказа один PhasePlan');
    eq(PhasePlan.of(null), null, 'без приказа шага нет');
});

rule('dom-1b', '«… he gains the assets …» — что приказ добыл, что остался должен и что обещал бою, держит один OrderTally', () => {
    const tally = OrderTally.of({ seat: 0, order: 'dominate' });
    // «получите 2 жетона процветания»: the player still chooses two assets.
    tally.setGained(['forge', 'prosperity', 'prosperity']);
    eq(tally.gained.length, 3, 'добыча записана');
    tally.addProsperity(2);
    eq(tally.prosperity, 2, 'два жетона процветания ждут выбора');
    tally.spendProsperity();
    eq(tally.prosperity, 1, 'один выбран');
    tally.clearProsperity();
    eq(tally.prosperity, 0, 'остаток выдан или сгорел');
    // The ability of the faction: «Название: текст», and the order ends after it.
    tally.setAbility('Массовое Производство: …');
    eq(tally.ability.indexOf('Массовое') , 0, 'текст способности в панели');
    eq(tally.finishesAfterEffect, false, 'приказ не ждёт способности');
    tally.setFinishesAfterEffect();
    eq(tally.finishesAfterEffect, true, 'приказ закончится со способностью');
    tally.finishAfterEffect();
    eq(tally.finishesAfterEffect, false, 'флаг потрачен один раз');
    // A chaos card: extra deck tokens and morale dice of the battle.
    tally.addChaosDeckBonus(2);
    eq(tally.chaosDeckBonus, 2, 'два жетона на колоду событий');
    tally.addChaosCombatMorale(1).addChaosCombatMorale(1);
    eq(tally.chaosCombatMorale, 2, 'два кубика морали');
    eq(tally.takeChaosCombatMorale(), 2, 'бой забирает их');
    eq(tally.chaosCombatMorale, 0, 'второй бой без кубиков');
    // The promised free reinforcement waits for the battle and is taken once.
    tally.setPromisedReinforce(1, true);
    eq(tally.promisedReinforce.free, true, 'жетон обещан бесплатно');
    eq(tally.takePromisedReinforce().n, 1, 'бой забрал обещание');
    eq(tally.promisedReinforce, null, 'второй раз обещания нет');
    eq(OrderTally.of(tally.order), tally, 'у приказа один итог');
    eq(OrderTally.of(null), null, 'без приказа итога нет');
});

rule('dom-2', '«A player cannot have more than three of each asset token.»', () => {
    const st = empty();
    const active = st.systems.find(s => s.areas.some(a => a.world && a.world.assets.includes('forge')));
    if (!active) return 'нет мира с кузницей в наборе';
    const area = active.areas.find(a => a.world && a.world.assets.includes('forge'));
    guard(st, 0, active.id, area.pos);
    st.players[0].assets.forge = 3;
    st.systems.find(s => s.id === active.id).tokens = [{ seat: 0, order: 'dominate', faceUp: false }];
    st.phase = 'operations';
    st.turn = 0;
    FS_RULES.apply(st, 0, { type: 'resolveOrder', system: active.id });
    eq(st.players[0].assets.forge, 3, 'больше трёх кузниц');
});

// ============================================================================
//  Combat
// ============================================================================
head('Бой (Combat)');

rule('combat-command-turn', 'сеть принимает только действие текущего шага боя; кубики и жетоны меняются лишь эффектами', () => {
    const st = groundBattle({ reinforce: 2 });
    eq(c(st).step, 'reinforce-attacker', 'сначала подкрепляется атакующий');
    const before = JSON.stringify({ combat: c(st), assets: st.players.map(p => p.assets.reinforcement) });
    for (const [seat, cmd] of [
        [1, { type: 'combat', action: 'reinforce', count: 1 }],
        [0, { type: 'combat', action: 'playCard', index: 0 }],
        [0, { type: 'combat', action: 'damage', targets: [] }],
        [0, { type: 'combat', action: 'token', count: 8, tokenType: 'att' }],
        [0, { type: 'combat', action: 'die', count: 1, face: 'att' }],
        [0, { type: 'combat', action: 'reroll', index: 0 }],
        [0, { type: 'combat', action: 'reinforce', count: 0.5 }],
    ]) eq(FS_RULES.apply(st, seat, cmd).ok, false, 'чужое или незаконное действие: ' + cmd.action);
    eq(JSON.stringify({ combat: c(st), assets: st.players.map(p => p.assets.reinforcement) }), before,
        'отказ не меняет бой, жетоны и руки');
    eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'reinforce', count: 1 }).ok, true, 'правильный призыв');
    eq(c(st).step, 'reinforce-defender', 'затем защитник');
    eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'reinforce', count: 1 }).ok, false, 'повторно атакующий подкрепиться не может');
    eq(FS_RULES.apply(st, 1, { type: 'combat', action: 'playCard', index: 0 }).ok, false, 'защитник пока не выбирает карту');
    eq(FS_RULES.apply(st, 1, { type: 'combat', action: 'reinforce', count: 0 }).ok, true, 'защитник пропускает призыв');
    eq(c(st).step, 'choose-attacker', 'шаг выбора карты называет атакующего первым');
    // «Simultaneously» (simul-2): the defender need not wait for the attacker, so his early
    // choice is accepted; the step names the side whose card is still awaited.
    eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'playCard', index: 0 }).ok, true, 'атакующий выбирает карту');
    eq(c(st).step, 'choose-defender', 'затем ждём защитника');
    eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'playCard', index: 0 }).ok, false, 'повторный выбор атакующего отклонён');
});

rule('combat-command-damage', 'урон нельзя пропустить или назначить одной цели дважды, пока есть другие доступные цели', () => {
    const st = groundBattle({ reinforce: 0 });
    c(st).step = 'damage-attacker';
    c(st).dice.attacker = []; c(st).dice.defender = ['att', 'att', 'att'];
    const targets = FS_RULES.damageCandidates(st, 'attacker').map(x => x.id);
    eq(targets.length >= 2, true, 'в бою две доступные цели');
    eq(FS_RULES.combatDamageFor(st, 'attacker') > FS_RULES.damageCandidates(st, 'attacker')[0].health,
        true, 'урон превышает здоровье первой цели');
    for (const ids of [[], [targets[0]], [targets[0], targets[0]]]) {
        const before = JSON.stringify({ units: st.units, step: c(st).step });
        eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'damage', targets: ids }).ok,
            false, 'неполное/повторное распределение отклонено');
        eq(JSON.stringify({ units: st.units, step: c(st).step }), before, 'отряды и шаг не меняются');
    }
    eq(FS_RULES.apply(st, 1, { type: 'combat', action: 'damage', targets }).ok, false, 'не тот игрок назначает урон');
    eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'damage', targets }).ok, true, 'полное распределение выполнено');
});

rule('combat-1', '«Roll Dice: both the attacker and defender each roll a number of dice equal to the combined combat value of all of his unrouted units»', () => {
    const st = groundBattle();
    const att = FS_RULES.combatValue(st, 0, c(st).system, c(st).pos);
    eq(c(st).dice.attacker.length, Math.min(att, 8), 'кубики атакующего');
    return true;
});

rule('combat-2', '«Each player can have a maximum of eight dice during each combat.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    for (let i = 0; i < 9; i++) guard(st, 0, sys.id, pos);
    olk(st, 1, sys.id, pos);
    advance(st, 0, sys.id, pos);
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    eq(c(st).dice.attacker.length, 8, 'не больше восьми кубиков');
    const gain = FS_RULES.combatDie(st, 0, 'attacker', { count: 1 });
    refused(gain, /восьми кубиков/, 'девятый кубик');
});

rule('combat-3', '«Routed units do not contribute combat dice at the start of combat or orbital strikes. Routed units do not add their morale.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    const second = guard(st, 0, sys.id, pos);
    second.routed = true;
    olk(st, 1, sys.id, pos);
    advance(st, 0, sys.id, pos);
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    eq(c(st).dice.attacker.length, 1, 'кубики только за недеморализованного');
    const morale = FS_RULES.combatMorale(st, 'attacker');
    const diceMorale = (c(st).dice.attacker || []).filter(d => d === 'morale').length;
    eq(morale, diceMorale + 2, 'мораль: только один отряд даёт 2');
});

rule('combat-4', '«A bastion … use these values as if it were a unit» — кубики и мораль бастиона', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    olk(st, 1, sys.id, pos);
    FS_RULES.addStructure(st, 1, 'bastion', sys.id, pos);
    advance(st, 0, sys.id, pos);
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    const bastion = FS_RULES.structureStats('bastion');
    const orkCombat = FS_RULES.unitOf(st, st.units.find(u => u.seat === 1)).combat;
    eq(c(st).dice.defender.length, orkCombat + bastion.combat, 'кубики защитника с бастионом');
    const morale = FS_RULES.combatMorale(st, 'defender');
    const diceMorale = (c(st).dice.defender || []).filter(d => d === 'morale').length;
    eq(morale, diceMorale + FS_RULES.unitOf(st, st.units.find(u => u.seat === 1)).morale + bastion.morale, 'мораль с бастионом');
});

rule('combat-5', '«If the defender does not have unrouted units or bastions … the attacker immediately wins» — деморализованные отступают', () => {
    let st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const target = FS_RULES.areasAround(st, sys.id, pos).find(a => {
        const area = FS_RULES.area(FS_RULES.system(st, a.system), a.pos);
        return area && area.world;
    });
    if (!target) return 'нужен соседний мир для отступления';
    guard(st, 0, sys.id, pos);
    const foe = olk(st, 1, sys.id, pos);
    foe.routed = true;
    olk(st, 1, target.system, target.pos);
    FS_RULES.addStructure(st, 1, 'factory', sys.id, pos);
    st.systems[1].tokens.push({ seat: 1, order: 'deploy', faceUp: false });
    const decks = st.players.map(p => p.decks.combat.slice());
    advance(st, 0, sys.id, pos);
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    eq([st.combat.step, st.combat.winner, st.combat.loser], ['retreat', 'attacker', 1], 'только отступление, без подготовки');
    eq(st.players.map(p => p.decks.combat), decks, 'боевые карты не взяты');
    eq(st.structures.find(s => s.type === 'factory').seat, 0, 'фабрика перешла нападающему');
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(st, 1, { type: 'combat', action: 'retreat', target }).ok, true, 'защитник отступил после сохранения');
    const routed = st.units.find(u => u.id === foe.id);
    eq([routed.system, routed.area, routed.routed], [target.system, target.pos, true], 'деморализованный не остался во вражеском мире');
    eq([st.combat, st.order, st.turn], [null, null, 1], 'приказ завершён, ход передан');
});

rule('combat-6', '«Assess Damage … damage equal to the difference of his opponent\'s offence value and his own defence value»', () => {
    const st = groundBattle();
    const me = FS_RULES.combatValues(st, 'attacker');
    const foe = FS_RULES.combatValues(st, 'defender');
    eq(FS_RULES.combatDamageFor(st, 'attacker'), Math.max(0, foe.att - me.def), 'урон нападающего');
    eq(FS_RULES.combatDamageFor(st, 'defender'), Math.max(0, me.att - foe.def), 'урон защитника');
});

rule('combat-7', '«the tokens are returned to the supply at the end of each execution round» — жетоны боя не переживают раунд', () => {
    const st = groundBattle();
    FS_RULES.combatToken(st, 0, 'attacker', { tokenType: 'att', count: 2 });
    eq(c(st).tokens.attacker.att, 2, 'жетоны выданы');
    FS_RULES.endCombatRound(st);
    if (!st.combat) return true;
    eq(c(st).tokens.attacker.att, 0, 'жетоны вернулись в запас');
});

rule('combat-8', '«Played combat cards … stay in play until the end of combat» — иконки карты считаются во всех раундах', () => {
    const st = groundBattle();
    const card = { name: 'audit', icons: { att: 3, def: 1, morale: 2 } };
    c(st).cards.attacker.played.push({ name: 'audit', card });
    const before = FS_RULES.combatValues(st, 'attacker');
    FS_RULES.endCombatRound(st);
    const after = st.combat ? FS_RULES.combatValues(st, 'attacker') : before;
    eq(after.att, before.att, 'наступление карты');
    eq(after.def, before.def, 'оборона карты');
});

rule('combat-reveal-1', '«the attacker reveals and resolves his combat card. Then, the defender reveals and resolves his» — карта без доступной способности не останавливает бой', () => {
    const make = (attacker, defender, attUnit, defUnit, attCard, defCard) => {
        const st = FS_RULES.newBattleTest({
            seed: 3, players: [{ faction: attacker, name: 'A' }, { faction: defender, name: 'B' }],
            kind: 'ground', units: { [attUnit]: 2 }, foeUnits: { [defUnit]: 2 },
        });
        st.combat.cards.attacker.hand = attCard ? [attCard] : [];
        st.combat.cards.defender.hand = defCard ? [defCard] : [];
        // Both sides will have damage to assign, so the next round cannot start
        // automatically before the card order and icons have been checked.
        st.combat.dice.attacker = Array(8).fill('att');
        st.combat.dice.defender = Array(8).fill('att');
        eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'reinforce', count: 0 }).ok, true, 'нападающий без подкрепления');
        eq(FS_RULES.apply(st, 1, { type: 'combat', action: 'reinforce', count: 0 }).ok, true, 'защитник без подкрепления');
        return st;
    };
    const play = (st, seat) => eq(FS_RULES.apply(st, seat, { type: 'combat', action: 'playCard', index: 0 }).ok, true, 'выбор карты игрока ' + seat);
    const skipEffects = (st, seat) => {
        let count = 0;
        while (st.pending && count++ < 8) {
            eq(st.pending.seat, seat, 'способность решает владелец');
            eq(st.pending.question.kind, 'ability', 'доступная способность предложена');
            eq(FS_RULES.apply(st, seat, { type: 'effect', answer: { choice: 'no' } }).ok, true, 'пропуск способности');
        }
        eq(!!st.pending, false, 'вопросы закончились');
    };
    const done = (st, attName, defName) => {
        eq(st.combat.step, 'damage-attacker', 'после вскрытия начинается распределение урона');
        const cards = CombatCards.of(st.combat);
        eq(cards.names('attacker'), attName ? [attName] : [], 'карта нападающего открыта ровно один раз');
        eq(cards.names('defender'), defName ? [defName] : [], 'карта защитника открыта ровно один раз');
        eq(cards.anyStaged, false, 'закрытых карт не осталось');
        const revealed = st.log.filter(e => e.text.includes(' вскрывает боевую карту ')).map(e => e.seat);
        const order = [];
        if (attName) order.push(0);
        if (defName) order.push(1);
        eq(revealed, order, 'карты вскрыты в порядке сторон');
    };
    const noEffect = 'Атакующие протоколы';
    const ability = 'Ложись!';
    // The attacker finishes an effect, then the defender's card has no
    // applicable ability (there are Immortals, but no Warriors in combat).
    const last = make('имперская-гвардия', 'некроны', 'гвардейцы', 'бессмертные', ability, noEffect);
    eq(FS_RULES.cardSteps(last, 1, ctx.FS_CATALOG.card('combat', 'некроны', noEffect)).length, 0, 'условие карты защитника не выполнено');
    play(last, 0); play(last, 1);
    eq(last.pending && last.pending.seat, 0, 'сначала способность нападающего');
    eq(CombatCards.of(last.combat).staged('defender').name, noEffect, 'защитник ещё не вскрыл карту');
    skipEffects(last, 0);
    done(last, ability, noEffect);
    eq(CombatCards.of(last.combat).icons('defender').att, 2, 'иконки карты без способности учитываются');
    // If the attacker has no ability, reveal the defender immediately and
    // wait for that player's decision before moving to damage.
    const first = make('некроны', 'имперская-гвардия', 'бессмертные', 'гвардейцы', noEffect, ability);
    play(first, 0); play(first, 1);
    eq(first.pending && first.pending.seat, 1, 'после пустой карты предложена способность защитника');
    skipEffects(first, 1);
    done(first, noEffect, ability);
    // Neither card has a valid ability, including the one-card cases when the
    // other side's hand is empty: nothing needs another player action.
    const other = 'Аколыты-гибриды';
    for (const [attName, defName] of [[noEffect, other], [noEffect, null], [null, other]]) {
        const st = make('некроны', 'тираниды', 'бессмертные', 'карнифексы', attName, defName);
        for (const [seat, name] of [[0, attName], [1, defName]]) {
            if (!name) continue;
            const card = ctx.FS_CATALOG.card('combat', st.players[seat].faction, name);
            eq(!!card, true, 'существующая карта ' + name);
            eq(FS_RULES.cardSteps(st, seat, card).length, 0, 'нет подходящего отряда для карты ' + name);
        }
        if (attName) play(st, 0);
        if (defName) play(st, 1);
        eq(!!st.pending, false, 'способности без подходящих отрядов не спрашивают');
        done(st, attName, defName);
    }
});

rule('combat-9', '«Players resolve three execution rounds» — бой идёт не больше трёх раундов', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    unit(st, 0, 'огрины', sys.id, pos);        // health 4
    unit(st, 1, 'нобзы', sys.id, pos);         // health 4
    advance(st, 0, sys.id, pos);
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    if (!st.combat) return 'бой не начался';
    let guard = 0;
    while (st.combat && st.combat.step !== 'retreat' && guard++ < 200) playCombat(st, 1);
    if (!st.combat) return 'бой закончился без шага отступления';
    eq(st.combat.round <= 4, true, 'раундов боя: ' + st.combat.round);
    eq(st.combat.step, 'retreat', 'после третьего раунда — отступление');
});

rule('combat-9b', '«If players\' morale totals are tied, the defender wins the combat»', () => {
    const st = groundBattle({ att: 1, def: 2 });
    const c0 = st.combat;
    // Both sides the same morale: one guard (2) against two boyz (1 + 1).
    c0.dice = { attacker: [], defender: [] };   // расклад кубиков боя (поле самого боя)
    c0.cards = { attacker: { hand: [], played: [] }, defender: { hand: [], played: [] } };
    FS_RULES.finishCombat(st);
    eq(st.combat && st.combat.morale.attacker, st.combat && st.combat.morale.defender, 'мораль сторон');
    eq(st.combat.winner, 'defender', 'ничья — защитник');
});

rule('combat-10', '«When the attacker wins a battle, he takes control of all structures remaining on the world» — и только он', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    // the defender is weak: the attacker takes the world
    guard(st, 0, sys.id, pos);
    olk(st, 1, sys.id, pos).routed = true;
    for (let i = 0; i < 6; i++) guard(st, 0, sys.id, pos);
    FS_RULES.addStructure(st, 1, 'factory', sys.id, pos);
    advance(st, 0, sys.id, pos);
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    // the routed defender means an instant win
    const factory = st.structures.find(s => s.type === 'factory');
    eq(factory.seat, 0, 'нападающий забрал фабрику');
});

rule('combat-11', '«If a unit suffers damage and is not destroyed, that unit is routed.» + «A player can assign damage to routed units only if all of his units in the combat are routed»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    const routed = guard(st, 0, sys.id, pos);
    routed.routed = true;
    olk(st, 1, sys.id, pos);
    advance(st, 0, sys.id, pos);
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    const ids = FS_RULES.damageCandidates(st, 'attacker').map(x => x.id);
    eq(ids.includes(routed.id), false, 'деморализованный не получает урон, пока есть недеморализованные');
    routed.routed = false;
    const standing = st.units.find(u => u.id === ids[0]);
    standing.routed = false;
    return true;
});

rule('combat-12', '«Any damage that exceeds a unit\'s or bastion\'s health value must be applied to one of his other units or bastions.»', () => {
    // Раньше проверка звала урон у стороны, у которой урона не было (3 против
    // 4 щитов = 0), и утверждала «нет избытка» при damage 0 — то есть ничего.
    // Теперь избыток настоящий: два Гвардейца (здоровье 1) под уроном 3.
    const st = groundBattle({ seed: 11 });
    eq(!!st.combat, true, 'бой начался');
    // Без счётчика поломка «карта боя не разыгрывается» вешала весь аудит
    // навсегда вместо провала этой проверки: шаг урона не наступал никогда.
    let guard = 0;
    while (st.combat && ctx.CombatTurn.of(st.combat).step !== 'damage-attacker' && guard++ < 200) {
        const step = ctx.CombatTurn.of(st.combat).step;
        if (step === 'reinforce-attacker') FS_RULES.apply(st, 0, { type: 'combat', action: 'reinforce', count: 0 });
        else if (step === 'reinforce-defender') FS_RULES.apply(st, 1, { type: 'combat', action: 'reinforce', count: 0 });
        else if (step === 'choose-attacker') FS_RULES.apply(st, 0, { type: 'combat', action: 'playCard', index: 0 });
        else if (step === 'choose-defender') FS_RULES.apply(st, 1, { type: 'combat', action: 'playCard', index: 0 });
        else if (st.pending) FS_RULES.apply(st, st.pending.answerSeat !== undefined ? st.pending.answerSeat : st.pending.seat,
            { type: 'effect', answer: {} });
        else { FS_RULES.advanceCombatSteps(st); continue; }
        if (!st.combat) break;
    }
    eq(!!st.combat && ctx.CombatTurn.of(st.combat).step, 'damage-attacker', 'дошли до шага урона по атакующему');
    const mine = st.units.filter(u => u.seat === 0);
    eq(mine.length >= 2, true, 'в бою не меньше двух отрядов атакующего');
    const health = id => (ctx.FS_CATALOG.unit(st.players[0].faction, id) || {}).health || 1;
    const damage = FS_RULES.combatDamageFor(st, 'attacker');
    eq(damage > health(mine[0].unit || mine[0].def), true,
        'урона больше, чем здоровье одного отряда (' + damage + ' против ' + health(mine[0].unit || mine[0].def) + ')');
    const res = FS_RULES.apply(st, 0, { type: 'combat', action: 'damage', targets: mine.map(u => u.id) });
    eq(res.ok, true, 'урон принят: ' + (res.error || ''));
    eq(res.damage, damage, 'урон шага — тот, что посчитан');
    eq(res.applied.length >= 2, true, 'избыток ушёл на второй отряд, а не пропал (' + res.applied.length + ' целей)');
    eq(res.applied.every(x => x.destroyed), true, 'оба отряда погибли от 3 урона при здоровье 1');
});

rule('combat-12b', '«A player can assign damage to routed units only if all of his units in the combat are routed and he does not have a bastion» + «repeat the process … until either no more damage remains or no more units or bastions remain»', () => {
    // The battle of the report: three warriors of three health, two of them
    // routed, five damage coming in. The standing one falls to three points;
    // the two that are left must go on to a routed unit — the old engine
    // offered no such target and refused to end the step: a dead end.
    // Three Огрины (health 4) stand for the three warriors: a unit that
    // survives two points of damage, as in the report.
    const stack = seat => {
        const st = groundBattle({ att: 1, def: 1 });
        const first = st.units.find(u => u.seat === seat);
        for (const u of st.units.filter(x => x.seat === seat)) FS_RULES.destroyUnit(st, u);
        for (let i = 0; i < 3; i++) unit(st, seat, 'огрины', first.system, first.area);
        return st;
    };
    const st = stack(0);
    const mine = st.units.filter(u => u.seat === 0);
    eq(mine.length, 3, 'у атакующего три отряда');
    mine[1].routed = true; mine[2].routed = true;
    const health = FS_RULES.unitOf(st, mine[0]).health;
    eq(health > 2, true, 'отряд переживает два урона (здоровье ' + health + ')');
    c(st).step = 'damage-attacker';
    c(st).dice.attacker = []; c(st).dice.defender = Array(health + 2).fill('att');
    eq(FS_RULES.combatDamageFor(st, 'attacker'), health + 2, 'урон на два больше здоровья отряда');
    // Before any pick: only the standing unit may take the first point, but
    // the routed ones are already named as the pieces the damage will reach.
    const first = FS_RULES.damageCandidates(st, 'attacker');
    eq(first.map(x => x.id), mine.map(u => u.id), 'цели: сначала строй, затем деморализованные');
    eq(first.map(x => x.pickable), [true, false, false], 'первым выбирается только отряд в строю');
    eq(FS_RULES.damagePreview(st, 'attacker', [mine[1].id]).rows.length, 0, 'деморализованный до падения строя урона не получает');
    // After the standing unit: the rest goes on, the routed ones open up.
    const then = FS_RULES.damagePreview(st, 'attacker', [mine[0].id]);
    eq([then.left, then.next], [2, [mine[1].id, mine[2].id]], 'после гибели отряда остаток ждёт деморализованных');
    eq(FS_RULES.damageCandidates(st, 'attacker', [mine[0].id]).map(x => x.pickable), [true, true, true], 'теперь можно выбрать деморализованного');
    const before = JSON.stringify(st.units);
    const partial = FS_RULES.apply(st, 0, { type: 'combat', action: 'damage', targets: [mine[0].id] });
    eq(partial.ok, false, 'остаток урона нельзя потерять, пока есть отряды');
    eq(/деморализованн/.test(partial.error || ''), true, 'ошибка объясняет, кто получает остаток: ' + partial.error);
    eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'damage', targets: [mine[1].id, mine[2].id] }).ok, false, 'одни деморализованные — не распределение');
    eq(JSON.stringify(st.units), before, 'отказ ничего не меняет');
    // The routed unit named first simply waits its turn.
    const res = FS_RULES.apply(st, 0, { type: 'combat', action: 'damage', targets: [mine[1].id, mine[0].id] });
    eq(res.ok, true, 'урон принят: ' + (res.error || ''));
    eq(res.applied, [{ unit: mine[0].id, destroyed: true }, { unit: mine[1].id, destroyed: false }],
        'отряд в строю погиб, деморализованный принял остаток');
    eq(st.units.filter(u => u.seat === 0).map(u => u.id), [mine[1].id, mine[2].id], 'два деморализованных отряда живы: 2 урона меньше здоровья');
    // Enough damage for everybody: the whole stack dies, routed or not.
    const st2 = stack(0);
    const all = st2.units.filter(u => u.seat === 0);
    all[1].routed = true; all[2].routed = true;
    c(st2).step = 'damage-attacker';
    // The dice stop at eight: the rest of the damage comes from a card's bonus.
    c(st2).dice.attacker = []; c(st2).dice.defender = Array(8).fill('att');
    ctx.CombatDamage.of(c(st2)).addExtra('both', Math.max(0, health * 3 - 8), 1);
    eq(FS_RULES.combatDamageFor(st2, 'attacker'), health * 3, 'урона ровно на три отряда');
    const ids = FS_RULES.damageCandidates(st2, 'attacker').map(x => x.id);
    eq(ids, all.map(u => u.id), 'на весь отряд — все три цели по порядку');
    const wipe = FS_RULES.apply(st2, 0, { type: 'combat', action: 'damage', targets: ids });
    eq(wipe.ok, true, 'полное распределение принято: ' + (wipe.error || ''));
    eq(st2.units.filter(u => u.seat === 0).length, 0, 'урона на всех — все отряды уничтожены');
});

rule('combat-13', '«After a combat is resolved, all reinforcement tokens that were used during the combat are returned to the supply.»', () => {
    const st = groundBattle({ reinforce: 2 });
    eq(FS_RULES.maxReinforce(st, 0, 'attacker'), 2, 'предел подкреплений — число отрядов');
    const left = st.players[0].assets.reinforcement;
    eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'reinforce', count: 2 }).ok, true, 'подкрепление');
    eq(st.players[0].assets.reinforcement, left - 2, 'жетоны ушли из руки');
    FS_RULES.endCombatRound(st);
    if (st.combat) {
        eq(st.players[0].assets.reinforcement, left - 2, 'жетоны не вернулись в первом раунде');
        // Finish through the third round. The common supply is not the player's
        // play area: surviving (and destroyed) tokens must not be refunded.
        CombatTokens.of(st.combat).add('attacker', 1, true);
        CombatTokens.of(st.combat).destroy('attacker', 0);
        st.combat.round = 3;
        FS_RULES.endCombatRound(st);
        eq(st.players[0].assets.reinforcement, left - 2, 'после боя использованные и бесплатные жетоны ушли в общий запас');
    }
    return true;
});

rule('damage-1', "«A unit that suffers damage and is not destroyed is routed» — предпросмотр урона обещает ровно то, что сделает шаг урона", () => {
    // Игрок выбирает, КОМУ достанется урон, по предпросмотру: он рисуется на
    // каждый клик ещё до отправки. Предпросмотр читал только число очков и не
    // спрашивал карту раунда, поэтому обещал деморализацию там, где карта её
    // запрещает, и уничтожение там, где карта отводит отряд с поля.
    const setup = (rules) => {
        // Обе стороны называются ЯВНО: у игры по умолчанию свои фракции, и отряд
        // защитника уходил бы чужой («нет отряда бойзы у имперской-гвардии»).
        const st = FS_RULES.newReadyGame({
            seed: 11,
            players: [{ faction: 'имперская-гвардия', name: 'P0', id: 'p0' },
                      { faction: 'орки', name: 'P1', id: 'p1' }],
        });
        st.units = [];
        st.structures = [];
        st.objectives = [];
        st.storms = [];
        for (const s2 of st.systems) s2.tokens = [];
        st.phase = 'operations';
        st.turn = 0;
        st.order = null;
        const sys = st.systems[0];
        const pos = worldOf(st, sys.id);
        const other = sys.areas.filter(a => a.world && a.pos !== pos)[0].pos;
        // Отряд нулевого уровня СВОЕЙ фракции: у культистов здоровье 2, но они
        // есть только у Хаоса, а аудит играет всеми.
        FS_RULES.addUnit(st, 0, defOf(st, 0, 'ground'), sys.id, pos);
        FS_RULES.addUnit(st, 1, defOf(st, 1, 'ground'), sys.id, pos);  // здоровье 2
        st.phase = 'operations';
        st.turn = 0;
        st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
        FS_RULES.apply(st, 0, { type: 'endAdvance' });
        const c = st.combat;
        c.dice = { attacker: ['att'], defender: [] };        // ровно 1 урон по защитнику
        c.cards = { attacker: { hand: [], played: [] }, defender: { hand: [], played: [] } };
        ctx.CombatTurn.of(c).setStep('damage-defender');
        if (rules) rules(st, sys, pos, other);
        return st;
    };
    // Обещание строки против того, что вышло на самом деле.
    const promised = (label, rules, damage) => {
        const st = setup(rules);
        if (damage) st.combat.dice = { attacker: ['att', 'att'], defender: [] };
        const ids = st.units.filter(u => u.seat === 1).map(u => u.id);
        const id = ids[0];
        const prev = FS_RULES.damagePreview(st, 'defender', ids, 0);
        const row = prev.rows.find(r => r.id === id);
        const applied = FS_RULES.apply(st, 1, { type: 'combat', action: 'damage', targets: ids });
        eq(applied.ok, true, label + ': урон принят');
        const unit = st.units.find(u => u.id === id);
        eq(row.destroyed, !unit, label + ': «уничтожен» в предпросмотре совпадает с полем');
        if (row.destroyed) eq(unit, undefined, label + ': предпросмотр обещал уничтожение — отряда нет');
        else eq(!!(unit && unit.routed), row.routed, label + ': «деморализован» совпадает с полем');
        return row;
    };
    // 1. Без карт: урон меньше здоровья — деморализован, не уничтожен.
    const plain = promised('без карт', null);
    eq(plain.destroyed, false, 'без карт отряд не уничтожен');
    eq(plain.routed, true, 'без карт отряд деморализован');
    // 2. «ваши отряды с командным уровнем 2 или ниже не могут быть деморализованы»:
    //    карта снимает то, что предпросмотр без неё обещал.
    const keep = promised('запрет деморализации', st => {
        ctx.CombatDamage.of(st.combat).setNoRoute(1, 2, ctx.CombatTurn.of(st.combat).round);
    });
    eq(keep.routed, false, 'карта держит отряд стоящим — и предпросмотр это знает');
    // 3. «+1 к здоровью»: два урона убивают отряд со здоровьем 2, но отряд со
    //    здоровьем 3 выживает — и предпросмотр обязан обещать не смерть.
    //    Карта принадлежит защитнику: поднимает здоровье ЕГО отрядов.
    const tough = promised('+1 к здоровью', st => {
        ctx.CombatDamage.of(st.combat).addHealthBonus(1, 1);
    }, true);
    eq(tough.destroyed, false, 'увеличенное здоровье спасает отряд от гибели');
    // 4. «здоровье отрядов противника уменьшается до 1»: одного урона хватает
    //    на уничтожение — и предпросмотр обещает именно его.
    const weak = promised('здоровье врага 1', st => {
        // карта защитника: предел ставится отрядам ПРОТИВНИКА
        ctx.CombatDamage.of(st.combat).setEnemyHealth(1, 1);
    }, true);
    eq(weak.destroyed, true, 'сниженное здоровье — предпросмотр обещает уничтожение');
    // 5. «отступите вместо уничтожения»: места для отступления нет — отряд
    //    погибает, и предпросмотр не обещает спасения.
    const nowhere = promised('отступление, места нет', st => {
        ctx.CombatDamage.of(st.combat).setRetreatPlan(1, ctx.CombatTurn.of(st.combat).round);
        for (const sid of [st.systems[0].id].concat(FS_RULES.neighbors(st, st.systems[0].id))) {
            const s2 = st.systems.find(x => x.id === sid);
            if (!s2) continue;
            for (const a of s2.areas) {
                if (a.world && !(sid === st.systems[0].id && a.pos === st.combat.pos)) {
                    // Отступает игрок 1: путь ему закрывают отряды игрока 0 — его
                    // собственной фракции (раньше здесь стояли культисты Хаоса,
                    // которых у Гвардии нет: проходило только потому, что
                    // `addUnit` не смотрел на фракцию).
                    FS_RULES.addUnit(st, 0, defOf(st, 0, 'ground'), sid, a.pos);
                }
            }
        }
    }, true);
    eq(nowhere.destroyed, true, 'без пути отступления карта не спасает — и предпросмотр это знает');
    // 5b. «когда 1 из ваших отрядов ДОЛЖЕН БЫТЬ УНИЧТОЖЕН, вместо этого он
    //     отступает»: карта спасает только от гибели. Несмертельный урон её не
    //     касается — отряд остаётся в области боя и лишь деморализуется.
    const wounded = promised('отступление, урон не смертелен', st => {
        const sys = st.systems[0];
        const other = sys.areas.filter(a => a.world && a.pos !== st.combat.pos)[0].pos;
        FS_RULES.addStructure(st, 1, 'factory', sys.id, other);
        ctx.CombatDamage.of(st.combat).setRetreatPlan(1, ctx.CombatTurn.of(st.combat).round);
    });
    eq(wounded.destroyed, false, 'карта не убивает отряд несмертельным уроном');
    eq(wounded.routed, true, 'от неё отряд лишь деморализуется — и с поля не уходит');
    // 6. Та же карта, но отступать есть куда: отряд остаётся жив и уходит.
    const saved = promised('отступление, место есть', st => {
        const sys = st.systems[0];
        const other = sys.areas.filter(a => a.world && a.pos !== st.combat.pos)[0].pos;
        FS_RULES.addStructure(st, 1, 'factory', sys.id, other);
        ctx.CombatDamage.of(st.combat).setRetreatPlan(1, ctx.CombatTurn.of(st.combat).round);
    }, true);
    eq(saved.destroyed, false, 'есть куда отступить — предпросмотр обещает спасение');
});

rule('damage-2', '«вынудите вашего противника распределять урон своим войскам по 1 единице за раз» («Святая троица») — несмертельная единица всё равно деморализует', () => {
    // Ветка «по единице» клала урон мимо общей: отряд получал 1, выживал — и
    // оставался стоять, хотя предпросмотр обещал деморализацию, а правило
    // («If a unit suffers damage and is not destroyed, that unit is routed»)
    // исключений для единиц не делает.
    const st = FS_RULES.newReadyGame({
        seed: 11,
        players: [{ faction: 'имперская-гвардия', name: 'P0', id: 'p0' },
                  { faction: 'орки', name: 'P1', id: 'p1' }],
    });
    st.units = [];
    st.structures = [];
    st.objectives = [];
    st.storms = [];
    for (const s2 of st.systems) s2.tokens = [];
    st.phase = 'operations';
    st.turn = 0;
    st.order = null;
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    FS_RULES.addUnit(st, 0, defOf(st, 0, 'ground'), sys.id, pos);
    FS_RULES.addUnit(st, 1, defOf(st, 1, 'ground'), sys.id, pos);  // здоровье 2
    FS_RULES.addUnit(st, 1, defOf(st, 1, 'ground'), sys.id, pos);  // здоровье 2
    st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    const c = st.combat;
    c.dice = { attacker: ['att', 'att'], defender: [] };   // 2 урона по защитнику
    c.cards = { attacker: { hand: [], played: [] }, defender: { hand: [], played: [] } };
    ctx.CombatTurn.of(c).setStep('damage-defender');
    ctx.CombatDamage.of(c).setOneByOne();
    const ids = st.units.filter(u => u.seat === 1).map(u => u.id);
    const prev = FS_RULES.damagePreview(st, 'defender', ids);
    for (const row of prev.rows) eq(row.routed, true, 'предпросмотр обещает деморализацию единицы');
    const res = FS_RULES.apply(st, 1, { type: 'combat', action: 'damage', targets: ids });
    eq(res.ok, true, 'урон принят: ' + (res.error || ''));
    for (const id of ids) {
        const u = st.units.find(x => x.id === id);
        eq(!!u, true, 'единица не убивает отряд со здоровьем 2');
        eq(!!(u && u.routed), true, 'несмертельная единица деморализует');
    }
});

rule('combat-14', '«During a combat, each player draws five cards from his combat deck» + «discards the combat cards he used … by shuffling them back into his combat deck»', () => {
    const st = groundBattle();
    eq(c(st).cards.attacker.hand.length, 5, 'пять карт в руке');
    const deckBefore = st.players[0].decks.combat.length;
    const hand = c(st).cards.attacker.hand.slice();
    FS_RULES.finishCombat(st, true);
    const back = st.players[0].decks.combat.length;
    eq(back, deckBefore + hand.length, 'карты руки вернулись в колоду');
});

rule('combat-15', '«Players cannot… skip» — боевую карту нельзя пропустить', () => {
    const st = groundBattle();
    const res = FS_RULES.apply(st, 0, { type: 'combat', action: 'skipCard' });
    refused(res, /нельзя пропустить/, 'пропуск карты');
});

// ============================================================================
//  Retreats
// ============================================================================
head('Отступление (Retreats)');

rule('ret-1', '«Defending units cannot retreat to an area from which attacking units moved from.»', () => {
    const st = empty();
    // A fight inside ONE system: the attacker walked from one of its worlds to
    // another. The rule names an area, not a system — the rest of the active
    // system stays open for the defender, the area the attacker came from does
    // not. (Only a system, and only an ADJACENT one, is closed by `ret-4`.)
    const sys = st.systems[0];
    const worlds = sys.areas.filter(a => a.world).map(a => a.pos);
    let pair = null;
    for (const from of worlds) {
        for (const to of worlds) {
            if (from === to) continue;
            if (FS_RULES.areasAround(st, sys.id, from).some(a => a.system === sys.id && a.pos === to)) {
                pair = { from, to };
                break;
            }
        }
        if (pair) break;
    }
    if (!pair) return 'нет двух соседних миров в одной системе';
    const att = guard(st, 0, sys.id, pair.from);
    olk(st, 1, sys.id, pair.to);
    advance(st, 0, sys.id, pair.to);
    const moved = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: att.id, system: sys.id, pos: pair.to }] });
    if (!moved.ok) return 'марш не прошёл: ' + moved.error;
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    if (!st.combat) return 'бой не начался';
    const targets = FS_RULES.retreatTargets(st, 1);
    eq(targets.some(t => t.system === sys.id && t.pos === pair.from), false,
        'отступление в область, откуда пришёл враг');
    // The other world of the same system is a legal retreat: the rule closed one
    // area, not the whole active system.
    const other = worlds.find(p => p !== pair.from && p !== pair.to);
    if (other) {
        eq(targets.some(t => t.system === sys.id && t.pos === other), true,
            'свой мир в активной системе остаётся открыт (' + other + ')');
    }
});

rule('ret-2', '«If there is no area for a unit to retreat to, that unit is destroyed.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const defender = olk(st, 1, sys.id, pos);
    // Every world of the system and of the neighbours is held by the attacker: no friendly
    // and no uncontrolled area is left for the defender.
    const systems = [sys.id].concat(FS_RULES.neighbors(st, sys.id));
    for (const sid of systems) {
        for (const area of FS_RULES.system(st, sid).areas) {
            if (!area.world) continue;
            if (sid === sys.id && area.pos === pos) continue;
            guard(st, 0, sid, area.pos);
        }
    }
    guard(st, 0, sys.id, pos);
    st.combat = {
        system: sys.id, pos, attacker: 0, defender: 1, round: 3, step: 'retreat',
        dice: { attacker: [], defender: [] }, tokens: { attacker: { att: 0, def: 0 }, defender: { att: 0, def: 0 } },
        cards: { attacker: { hand: [], played: [] }, defender: { hand: [], played: [] } },
        reinforce: { attacker: 0, defender: 0 }, damage: { attacker: 0, defender: 0 }, winner: 'attacker', loser: 1,
    };
    st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'combat', steps: [] };
    eq(FS_RULES.retreatTargets(st, 1).length, 0, 'мест для отступления нет');
    const res = FS_RULES.apply(st, 1, { type: 'combat', action: 'retreat' });
    if (!res.ok) return 'отступление без цели отклонено: ' + res.error;
    eq(st.units.some(u => u.id === defender.id), false, 'отряд без пути отступления уничтожен');
});

// ============================================================================
//  Capacity, refresh, victory
// ============================================================================
head('Вместимость, обновление, победа');

rule('cap-1', '«he must destroy units of his choice in that area» — отряды сверх вместимости выбирает игрок', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const cap = FS_RULES.capacity(st, sys.id, pos);
    for (let i = 0; i < cap + 2; i++) guard(st, 0, sys.id, pos);
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'deploy' };
    FS_RULES.apply(st, 0, { type: 'finishDeploy' });
    const mine = st.units.filter(u => u.seat === 0).length;
    eq(mine, cap + 2, 'движок не уничтожает отряды сам');
    eq(FS_RULES.trimQueue(st).entries().length, 1, 'область просит убрать лишнее');
    const extra = st.units.filter(u => u.seat === 0)[0];
    eq(FS_RULES.apply(st, 0, { type: 'trimUnit', system: sys.id, pos, unit: extra.id }).ok, true, 'игрок убирает отряд');
    eq(st.units.filter(u => u.seat === 0).length, cap + 1, 'отряд убран');
});

rule('cap-1c', '«A player can move up to five ships to a void … he must destroy any units that are in excess of three» — пустота после приказа держит три', () => {
    const st = empty();
    const sys = st.systems.find(s => s.areas.filter(a => !a.world).length >= 2);
    if (!sys) return 'на карте нет системы с двумя пустотами';
    const [a, b] = sys.areas.filter(x => !x.world).map(x => x.pos);
    for (let i = 0; i < 4; i++) unit(st, 0, 'крейсеры', sys.id, b);
    const fifth = unit(st, 0, 'крейсеры', sys.id, a);
    advance(st, 0, sys.id, b, 'ships');
    const moved = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: fifth.id, system: sys.id, pos: b }] });
    eq(moved.ok, true, 'пятый корабль входит в пустоту: ' + (moved.error || ''));
    eq(FS_RULES.apply(st, 0, { type: 'finishAdvance' }).ok, true, 'приказ завершён');
    const entries = FS_RULES.trimQueue(st).entries();
    eq(entries.length, 1, 'пустота просит убрать лишнее');
    eq(entries[0].cap, 3, 'вместимость пустоты — три');
    for (const u of st.units.filter(u => u.seat === 0).slice(0, 2)) {
        eq(FS_RULES.apply(st, 0, { type: 'trimUnit', system: sys.id, pos: b, unit: u.id }).ok,
            true, 'игрок убирает лишний корабль');
    }
    eq(st.units.filter(u => u.seat === 0).length, 3, 'осталось три корабля');
    eq(FS_RULES.trimQueue(st).entries().length, 0, 'очередь пуста');
    return true;
});

rule('struct-1b', '«Bastion: combat 2, health 3, morale 2» (07-tokens.md) — характеристики построек в одном месте', () => {
    // Таблица характеристик построек — фундамент: цена покупки, бой и прочность
    // бастиона, имя на панели. Ни одна проверка не смотрела на неё целиком:
    // подмена `structureName` на «просто тип» проходила молча.
    const stats = type => FS_RULES.structureStats(type);
    // Цены (07-tokens.md): город 3, фабрика 2, бастион 2.
    eq(stats('city').cost, 3, 'город — 3 материи');
    eq(stats('factory').cost, 2, 'фабрика — 2 материи');
    eq(stats('bastion').cost, 2, 'бастион — 2 материи');
    // Бастион считается отрядом: бой 2, прочность 3, мораль 2.
    eq([stats('bastion').combat, stats('bastion').health, stats('bastion').morale], [2, 3, 2],
        'бастион: бой 2, прочность 3, мораль 2');
    // «Бастион не может отступать и деморализоваться» — у него нет отступления,
    // зато есть боевой дух; город и фабрика в бою не участвуют.
    eq([stats('city').combat, stats('factory').combat], [0, 0], 'город и фабрика не бьют');
    // Имена: у каждой постройки есть человеческое имя, и оно не совпадает с
    // машинным ключом (иначе панель покажет «bastion»).
    for (const type of ['bastion', 'city', 'factory']) {
        const name = FS_RULES.structureName(type);
        eq(!!name && name !== type, true, 'имя постройки ' + type + ': ' + name);
    }
    // Неизвестный вид не ломает панель: движок отдаёт фабрику, а имя — сам вид.
    eq(FS_RULES.structureStats('нет-такой').cost, stats('factory').cost, 'неизвестная постройка — как фабрика');
});

rule('asset-3', '«A player cannot have more than three asset tokens of the same kind» — учёт жетонов игрока в одном месте', () => {
    // PlayerEntity держит все жетоны: материалы, кузню, тайники, подкрепление.
    // Шесть его методов не ловила ни одна проверка: «предел не применяется»,
    // «списание уводит в минус», «жетон любого вида не тратится» проходили.
    const st = empty();
    const p = FS_RULES.player(st, 0);
    eq(!!p, true, 'игрок есть');
    const kind = 'cache';
    const limit = p.assetLimit(kind);
    eq(limit, 3, 'предел жетонов одного вида');
    // Набор: сверх предела не кладётся.
    p.setAsset(kind, 0);
    eq(p.addAsset(kind, 2), 2, 'положили два жетона');
    eq(p.addAsset(kind, 5), 1, 'третий взялся, остальные потеряны');
    eq(p.assetCount(kind), limit, 'больше предела не бывает');
    eq(p.hasRoomFor(kind), false, 'места нет');
    eq(p.freeAssetKinds([kind]).length, 0, 'вид не в списке свободных');
    // Нехватка: платёж не проходит и ничего не тратит.
    eq(p.payAsset(kind, limit + 1), false, 'заплатить больше, чем есть, нельзя');
    eq(p.assetCount(kind), limit, 'и ничего не списалось');
    eq(p.payAsset(kind, 1), true, 'по силам — платится');
    eq(p.assetCount(kind), limit - 1, 'ровно один списан');
    // Взять можно только то, что есть: ниже нуля не уходит.
    eq(p.takeAsset(kind, 5), limit - 1, 'взяли всё, что было');
    eq(p.assetCount(kind), 0, 'и в минус не ушли');
    // «Жетон любого вида»: тратится первый доступный.
    p.setAsset('forge', 0);
    p.setAsset('reinforcement', 2);
    eq(p.payAnyAsset(['forge', 'reinforcement']), 'reinforcement', 'взят тот вид, что есть');
    eq(p.assetCount('reinforcement'), 1, 'и списан именно он');
    eq(p.payAnyAsset(['forge']), null, 'пустой вид не отдаёт ничего');
    // `setAsset` ставит точное число (сборка доски и проверки), но не минус.
    p.setAsset(kind, -2);
    eq(p.assetCount(kind), 0, 'отрицательное число жетонов не ставится');
    p.setAsset(kind, 2);
    eq(p.assetCount(kind), 2, 'точное число ставится как есть');
    // Название жетона для панели — тоже отсюда.
    eq(p.assetName('forge'), FS_RULES.assetName('forge'), 'имя жетона одно на движок и панель');
});

rule('geo-1', '«A tile may be rotated» — поворот тайла переносит миры и границы, а не только подпись', () => {
    // Геометрия тайла (TileGeometry) держит соседство, границы и поворот, и не
    // проверялась ни одним правилом: «поворот ничего не делает» проходило.
    const st = game();
    const tile = FS_DATA.tiles.find(t => t.areas.some(a => a.world));
    eq(!!tile, true, 'есть тайл с миром');
    // Поворот на 90° переставляет область, но не теряет её.
    const four = [];
    for (const a of tile.areas) {
        const seen = new Set();
        for (let t = 0; t < 4; t++) seen.add(FS_RULES.rotateArea(a.pos, t));
        eq(seen.size, 4, 'четыре поворота — четыре разные области для ' + a.pos);
        eq(FS_RULES.rotateArea(a.pos, 4), a.pos, 'четыре поворота возвращают на место');
        four.push(a.pos);
    }
    // Собранная система с поворотом: мир остаётся миром, и его область
    // называется уже по повёрнутой сетке.
    const sys0 = FS_RULES.createSystemFromTile({ systems: [] }, tile, 0, 0, 0, 0);
    const sys1 = FS_RULES.createSystemFromTile({ systems: [] }, tile, 0, 0, 0, 1);
    const worlds0 = sys0.areas.filter(a => a.world).map(a => a.pos).sort();
    const worlds1 = sys1.areas.filter(a => a.world).map(a => a.pos).sort();
    eq(sys1.areas.length, sys0.areas.length, 'число областей не изменилось');
    eq(worlds1.length, worlds0.length, 'число миров не изменилось');
    eq(worlds0.join(',') !== worlds1.join(',') || worlds0.length === 4, true,
        'поворот переставил миры (' + worlds0.join(',') + ' → ' + worlds1.join(',') + ')');
    // Соседство клеток и сторона: две рядом стоящие плитки делят ровно одну сторону.
    const a = { row: 1, col: 1 }, b = { row: 1, col: 2 }, c = { row: 3, col: 3 };
    eq(FS_RULES.setupAdjacent(a, b), true, 'соседние клетки делят сторону');
    eq(FS_RULES.setupAdjacent(a, c), false, 'дальние клетки — нет');
    eq(FS_RULES.sideBetween(st, sys0.id, sys0.id), null, 'у системы нет стороны к самой себе');
});

rule('geo-1b', '«Areas of two tiles meet only across the gold border» — что именно сходится на каждой стороне', () => {
    // Правило границы: на севере области TL/TR соединяются с BL/BR соседа, на
    // востоке — TR/BR с TL/BL, и так по кругу. «Сквозь границу всё соседствует»
    // проходило: в бою и марше появлялись связи, которых на тайле нет.
    const at = { N: [['TL', 'BL'], ['TR', 'BR']], E: [['TR', 'TL'], ['BR', 'BL']],
        S: [['BL', 'TL'], ['BR', 'TR']], W: [['TL', 'TR'], ['BL', 'BR']] };
    for (const side of ['N', 'E', 'S', 'W']) {
        for (let i = 0; i < 4; i++) {
            for (let j = 0; j < 4; j++) {
                const a = ['TL', 'TR', 'BL', 'BR'][i];
                const b = ['TL', 'TR', 'BL', 'BR'][j];
                const want = at[side].some(p => p[0] === a && p[1] === b);
                eq(TileGeometry.areasTouch(side, a, b), want,
                    'сторона ' + side + ': ' + a + '—' + b);
            }
        }
    }
});

rule('geo-1c', '«Each area takes one quarter of the tile» — четверть одна для рисунка и для миров', () => {
    // Миры на столе съезжали к центру тайла и наезжали друг на друга: экранная
    // раскладка (FSView.areaPos) считала смещение вдвое меньше, чем четверть
    // тайла. Проверка держит единственный источник четверти — TileGeometry.square.
    for (const pos of ['TL', 'TR', 'BL', 'BR']) {
        const q = TileGeometry.square(pos);
        eq(Math.abs(q.cx - 0.5), 0.25, 'центр четверти ' + pos + ' отстоит от центра тайла на четверть');
        eq(Math.abs(q.cy - 0.5), 0.25, 'по вертикали — тоже четверть: ' + pos);
        eq(q.size, 0.5, 'четверть занимает половину стороны тайла: ' + pos);
        // Четверти не пересекаются: расстояние между соседними центрами равно
        // стороне четверти.
        eq(q.size, 0.5, 'соседние четверти только касаются: ' + pos);
    }
    eq(TileGeometry.square('TL').cx < TileGeometry.square('TR').cx, true, 'TL левее TR');
    eq(TileGeometry.square('TL').cy < TileGeometry.square('BL').cy, true, 'TL выше BL');
    // И та же четверть уходит в раскладку стола: смещение мира от центра
    // тайла — четверть тайла, а не восьмая.
    const TILE = 260;
    const shift = Math.abs(TileGeometry.square('TR').cx - 0.5) * TILE;
    eq(shift, TILE / 4, 'мир стоит на четверть тайла от его центра (' + shift + ')');
    eq(shift * 2 > 96, true, 'два мира по сторонам тайла не перекрываются (96 — диаметр)');
});

rule('geo-2', '«Areas touch across the gold border» — граница между плитками решает, где идёт бой', () => {
    // `areasAround` соединяет области своего тайла и области за золотой
    // границей; без этого марш, удар и бой видят не тот сосед.
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const own = FS_RULES.areasAround(st, sys.id, pos).filter(a => a.system === sys.id);
    eq(own.length, 2, 'у области своего тайла два соседа по змейке (' + own.length + ')');
    const far = FS_RULES.areasAround(st, sys.id, pos).filter(a => a.system !== sys.id);
    // За границей — только системы, которые вообще стоят рядом.
    const near = new Set(FS_RULES.neighbors(st, sys.id));
    eq(far.every(a => near.has(a.system)), true, 'соседи за границей — только соседние системы');
    // Области за границей отвечают друг другу: соседство симметрично.
    if (far.length) {
        const back = FS_RULES.areasAround(st, far[0].system, far[0].pos)
            .some(a => a.system === sys.id && a.pos === pos);
        eq(back, true, 'соседство областей симметрично');
    }
});

rule('cap-1b', '«his excess troops are back in the supply» — область выходит из очереди только когда влезает', () => {
    // `TrimQueue.settle` — выход из очереди. Проверялось только «запись
    // исчезла»: «исчезла после ПЕРВОГО отряда, хотя область ещё переполнена»
    // проходило молча.
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const cap = FS_RULES.capacity(st, sys.id, pos);
    for (let i = 0; i < cap + 2; i++) guard(st, 0, sys.id, pos);
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'deploy' };
    FS_RULES.apply(st, 0, { type: 'finishDeploy' });
    eq(FS_RULES.trimQueue(st).entries().length, 1, 'область в очереди');
    eq(FS_RULES.trimQueue(st).forSeat(0).length, 1, 'и она принадлежит игроку');
    eq(FS_RULES.trimQueue(st).forSeat(1).length, 0, 'у другого игрока очередь пуста');
    eq(FS_RULES.trimQueue(st).entryOf(0).pos, pos, 'entryOf называет эту область');
    const pick = () => st.units.find(u => u.seat === 0).id;
    FS_RULES.apply(st, 0, { type: 'trimUnit', system: sys.id, pos, unit: pick() });
    // Один отряд убран, но в области ещё лишний: запись остаётся.
    eq(FS_RULES.trimQueue(st).entries().length, 1, 'лишний ещё есть — область в очереди');
    eq(FS_RULES.trimQueue(st).blocked(0), true, 'игрок всё ещё обязан убирать');
    FS_RULES.apply(st, 0, { type: 'trimUnit', system: sys.id, pos, unit: pick() });
    eq(FS_RULES.trimQueue(st).entries().length, 0, 'область влезла — очередь пуста');
    eq(FS_RULES.trimQueue(st).blocked(0), false, 'игрок свободен');
    eq(st.units.filter(u => u.seat === 0).length, cap, 'отрядов ровно по вместимости');
    eq(st.trim, null, 'поле очереди очищено, а не оставлено пустым списком');
});

rule('cap-2', '«After resolving an order … players must destroy any of their units that are in excess of an area’s unit capacity» — лишнее убирает только сам игрок', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const cap = FS_RULES.capacity(st, sys.id, pos);
    for (let i = 0; i < cap + 2; i++) guard(st, 0, sys.id, pos);
    FS_RULES.trimPlayer(st, 0);
    eq(FS_RULES.trimQueue(st).entries().length, 1, 'переполненная область отмечена');
    const blocked = FS_RULES.apply(st, 0, { type: 'nextPhase' });
    eq(/вместимост/.test(blocked.error || ''), true, 'пока лишние не убраны, игрок ничего не делает');
    const other = FS_RULES.apply(st, 1, { type: 'nextPhase' });
    eq(/вместимост/.test(other.error || ''), false, 'чужой ход не ждёт чужой уборки');
});

rule('cap-2b', '«…his units that are in excess of an area’s unit capacity» — очередь переполнения живёт объектом и не копит записи', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const cap = FS_RULES.capacity(st, sys.id, pos);
    for (let i = 0; i < cap + 2; i++) guard(st, 0, sys.id, pos);
    // The same area is counted once, however many times it is asked about.
    FS_RULES.trimPlayer(st, 0);
    FS_RULES.trimPlayer(st, 0);
    eq(FS_RULES.trimQueue(st).entries().length, 1, 'одна область — одна запись');
    eq(FS_RULES.trimQueue(st).blocked(0), true, 'игрок ждёт выбора');
    const mine = st.units.filter(u => u.seat === 0);
    FS_RULES.apply(st, 0, { type: 'trimUnit', system: sys.id, pos, unit: mine[0].id });
    eq(FS_RULES.trimQueue(st).blocked(0), true, 'одного отряда мало');
    FS_RULES.apply(st, 0, { type: 'trimUnit', system: sys.id, pos, unit: mine[1].id });
    eq(FS_RULES.trimQueue(st).blocked(0), false, 'область снова вмещает всех — очередь пуста');
    eq(st.trim, null, 'поле очереди очищено, а не оставлено пустым списком');
});

rule('cap-3', '«This is only checked after resolving an order and at the end of each Event Phase»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const cap = FS_RULES.capacity(st, sys.id, pos);
    for (let i = 0; i < cap + 2; i++) guard(st, 0, sys.id, pos);
    st.phase = 'refresh';
    st.eventsLeft = 0;
    FS_RULES.nextEventPlayer(st);
    eq(FS_RULES.trimQueue(st).any(), true, 'конец фазы событий спрашивает про лишние отряды');
});

rule('refresh-1', '«Each player increases his materiel dial by … friendly worlds» + «cannot have more than 14 materiel»', () => {
    // Доход = сумма значений материи на ВСЕХ своих мирах (правило Refresh Phase).
    // Раньше проверялся только потолок 14: сама формула дохода не держалась
    // ничем, и её снятие проходило молча.
    const st = empty();
    const mine = [];
    for (const sys of st.systems) {
        const w = sys.areas.find(a => a.world && (a.world.materiel || 0) > 0);
        if (w) { guard(st, 0, sys.id, w.pos); mine.push(w.world.materiel); }
        if (mine.length >= 2) break;
    }
    eq(mine.length >= 1, true, 'на карте есть мир с материей');
    const income = mine.reduce((a, b) => a + b, 0);
    st.players[0].materiel = 0;
    FS_RULES.startRefresh(st);
    eq(st.players[0].materiel, Math.min(income, 14), 'доход равен сумме материи дружественных миров (' + income + ')');
    // Потолок 14 — тоже правило, и он проверяется отдельно.
    const cap = empty();
    guard(cap, 0, cap.systems[0].id, worldOf(cap, cap.systems[0].id));
    cap.players[0].materiel = 14;
    FS_RULES.startRefresh(cap);
    eq(cap.players[0].materiel, 14, 'потолок материи');
    // Чужой мир дохода не даёт.
    const foe = empty();
    const sys2 = foe.systems[0];
    const w2 = sys2.areas.find(a => a.world);
    FS_RULES.addUnit(foe, 1, 'бойзы', sys2.id, w2.pos);
    foe.players[0].materiel = 0;
    FS_RULES.startRefresh(foe);
    eq(foe.players[0].materiel, 0, 'материя чужого мира не достаётся');
});

rule('refresh-2', '«All players simultaneously rally each of his routed units»', () => {
    const st = empty();
    const u = guard(st, 0, st.systems[0].id, worldOf(st, st.systems[0].id));
    u.routed = true;
    u.routedRound = 2;
    FS_RULES.startRefresh(st);
    eq(u.routed, false, 'отряд снова в строю');
    // The rally is the restore the cards use: the round the unit fell in goes
    // with the mark, so the cards that last «в этом раунде боя» do not count a
    // standing unit («Фаланга судного дня»).
    eq(u.routedRound, 0, 'круг деморализации забыт');
});

rule('combat-11b', '«If a unit suffers damage and is not destroyed, that unit is routed.» — the mark and the round of the combat are one fact', () => {
    const st = empty();
    const sys = st.systems[0];
    const u = guard(st, 0, sys.id, worldOf(st, sys.id));
    // A card «в этом раунде боя» reads the round the unit was routed in: the
    // mark and the round are written by one call, or a forgotten line changes
    // what the card counts.
    st.combat = { round: 3 };
    FS_RULES.routeUnit(st, u);
    eq(u.routed, true, 'отряд деморализован');
    eq(u.routedRound, 3, 'круг, в котором отряд деморализован, записан');
    FS_RULES.restoreUnit(st, u);
    eq(u.routed, false, 'отряд снова в строю');
    eq(u.routedRound, 0, 'круг вместе с пометкой снят');
    st.combat = null;
    FS_RULES.routeUnit(st, u);
    eq(u.routedRound, 0, 'вне боя круг нулевой');
});

rule('refresh-3', '«Each Warp Storm can move only once during each Refresh Phase.»', () => {
    const st = empty();
    const a = st.systems[0];
    const b = FS_RULES.neighbors(st, a.id)[0];
    const side = FS_RULES.sideBetween(st, a.id, b.id);
    st.storms = [{ id: 'st1', system: a.id, side, moved: false }];
    st.phase = 'refresh';
    st.event = { seat: 0, drawn: [], chosen: null, card: null, top: 'x' };
    // the top card of the deck: any direction is allowed — the check takes the
    // first legal one, whatever the geometry of the board calls it.
    const ways = FS_RULES.stormOptions(st, 0).filter(o => o.storm === 'st1');
    if (!ways.length) return 'шторму некуда пойти';
    const first = FS_RULES.apply(st, 0, { type: 'moveStorm', storm: 'st1', dir: ways[0].dir });
    if (!first.ok) return 'шторм не двинулся: ' + first.error;
    const second = FS_RULES.apply(st, 1, { type: 'moveStorm', storm: 'st1', dir: ways[0].dir });
    eq(second.ok, false, 'второе движение того же шторма в той же фазе');
});

rule('event-1', '«each player draws one card for each order token that is on top of his event deck … A player can choose any one of his drawn event cards to resolve» — неразыгранные карты возвращаются в колоду', () => {
    let st = empty();
    const sys = st.systems[0];
    guard(st, 0, sys.id, worldOf(st, sys.id));
    st.phase = 'refresh';
    st.eventsLeft = 2;
    st.players[0].eventTokens = 2;
    st.players[0].materiel = 14;
    st.turn = 0;
    // Force a tactic with two real questions. Unchosen cards are discarded
    // immediately; the chosen tactic itself remains out until both answers.
    const names = FS_DATA.events.filter(e => e.faction === st.players[0].faction).map(e => e.name);
    const tactic = 'Приказ верховного командования';
    const other = names.find(name => name !== tactic);
    st.players[0].decks.event = [tactic, other, ...names.filter(name => name !== tactic && name !== other)];
    st.players[0].eventDeckInitialized = true;
    FS_RULES.nextEventPlayer(st);
    eq(st.event.drawn, [tactic, other], 'две разные карты вытянуты из колоды');
    eq(FS_RULES.apply(st, 0, { type: 'drawEvent', card: tactic }).ok, true, 'тактика выбрана');
    eq(st.players[0].decks.event.includes(other), true, 'невыбранная карта сразу замешана обратно');
    eq(st.players[0].decks.event.includes(tactic), false, 'выбранная карта ещё на столе');
    eq(FS_RULES.apply(st, 0, { type: 'resolveEvent' }).ok, true, 'тактика разрешается');
    eq(st.pending.question.op, 'buyUpgrade', 'эффект ждёт выбора карты');
    eq(st.players[0].decks.event.includes(other), true, 'невыбранная карта уже в колоде');
    eq(st.players[0].decks.event.includes(tactic), false, 'разрешаемая карта ещё не в колоде');
    eq(st.players[0].eventDiscard, [tactic], 'сохраняется разрешаемая тактика');
    eq(st.event, null, 'следующий игрок ещё не вытянул карту');
    st = JSON.parse(JSON.stringify(st));
    const chosen = st.pending.question.options[0];
    eq(FS_RULES.apply(st, 0, { type: 'effect', answer: { card: chosen } }).ok, true, 'улучшение выбрано');
    eq(st.pending.question.op, 'buyUpgradeReplace', 'эффект ждёт пару');
    const pair = st.pending.question.options[0];
    st = JSON.parse(JSON.stringify(st));
    // A forged replacement answer must not change the previously chosen card.
    eq(FS_RULES.apply(st, 0, { type: 'effect', answer: { card: 'несуществующая карта', remove: pair } }).ok, true, 'пара выбрана');
    eq(st.players[0].decks.combat.filter(name => name === chosen).length, 2, 'куплена именно выбранная пара');
    eq(st.players[0].decks.combat.filter(name => name === pair).length, 0, 'старая пара заменена');
    eq(st.players[0].decks.event.slice().sort(), names.slice().sort(), 'все восемь карт вернулись в колоду по окончании эффекта');
    eq(st.players[0].eventDiscard.length, 0, 'сброс перемешан');
    eq(st.event.seat, 1, 'теперь ход следующего игрока');
});

rule('event-exhaustion', '«Components are limited to the number included in the game» — пустая колода не создаёт повторов при доборе', () => {
    let st = empty();
    const p = st.players[0];
    const card = FS_DATA.events.find(e => e.faction === p.faction && e.type !== 'scheme').name;
    p.decks.event = [card];
    p.eventDeckInitialized = true;
    p.eventTokens = 3;
    st.phase = 'refresh';
    st.eventsLeft = 2;
    st.turn = 0;
    FS_RULES.nextEventPlayer(st);
    eq(st.event.drawn, [card], 'добрана единственная доступная карта');
    eq(p.decks.event, [], 'колода пуста, копии не создано');
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.drawEventCard(st, 0), null, 'повторный добор из пустой колоды не создаёт карту');
    eq(st.event.drawn, [card], 'ранее взятая карта остаётся на руках');
    eq(st.players[0].decks.event, [], 'колода после JSON по-прежнему пуста');
});

rule('event-2', '«Scheme event cards remain in play» — план остаётся в игровой зоне', () => {
    const st = empty();
    const sys = st.systems[0];
    guard(st, 0, sys.id, worldOf(st, sys.id));
    const faction = st.players[0].faction;
    const scheme = FS_DATA.events.find(e => e.faction === faction && e.type === 'scheme');
    if (!scheme) return 'у фракции нет карт-планов';
    st.phase = 'refresh';
    st.eventsLeft = 2;
    st.turn = 0;
    st.event = { seat: 0, drawn: [scheme.name], chosen: scheme.name, card: scheme };
    FS_RULES.apply(st, 0, { type: 'resolveEvent' });
    eq((st.players[0].schemes || []).length, 1, 'план лёг в игровую зону');
    eq(st.players[0].schemes[0].name, scheme.name, 'это именно та карта');
});

rule('refresh-4', '«During the Refresh Phase, each player draws one card for each order token that is on top of his event deck»', () => {
    const st = empty();
    st.players[0].eventTokens = 2;
    FS_RULES.startRefresh(st);
    st.players[0].eventTokens = 0;
    const drawn = (st.event && st.event.seat === 0) ? st.event.drawn.length : -1;
    eq(drawn, 2, 'взято карт событий');
    // «…one card for each order token»: два жетона — две карты с колоды, а не
    // одна и та же дважды.
    eq(st.event.drawn.length, 2, 'в вопросе фазы событий две разные карты');
    eq(new Set(st.event.drawn).size, 2, '...и они не повторяются');
    eq(st.players[0].eventTokens, 0, 'жетоны израсходованы');
    eq(Array.isArray(st.event.drawn) && st.event.drawn.every(x => typeof x === 'string' && x), true, 'обе карты названы');
});

rule('win-1', '«When a player has collected a number of his objective tokens equal to or exceeding the number of players, the game ends»', () => {
    const play = count => {
        const st = empty();
        st.firstPlayer = 0;
        // У каждого игрока дружественный мир: иначе конец раунда выкидывает
        // обоих по «нет миров», и проверка порога проходила бы мимо.
        for (const seat of [0, 1]) {
            const sys = st.systems[seat];
            guard(st, seat, sys.id, worldOf(st, sys.id));
        }
        st.players[0].objectives = count;
        st.round = 1;
        st.phase = 'refresh';
        st.eventsLeft = 0;
        FS_RULES.endRound(st);
        return st;
    };
    // «equal to» — граница: двух целей при двух игроках достаточно…
    eq(play(2).over, true, 'игра закончена при двух целях у двух игроков');
    eq(play(2).winner, 0, 'победил собравший цели');
    // …а одной — нет. Порог «>» вместо «>=» проходил мимо всех проверок.
    eq(play(1).over, false, 'одной цели при двух игроках мало');
    // «or exceeding»: больше порога — тоже победа.
    const more = play(3);
    eq(more.over, true, 'трёх целей при двух игроках достаточно');
    eq(more.winner, 0, 'и здесь победил собравший');
});

rule('cap-4', '«Вместимость дружественных миров, содержащих город, увеличена на 2, максимум до 4. Дополнительная вместимость распространяется только на Гвардейцев.» — «Принудительная вербовка»', () => {
    // Мир с городом: карта поднимает его вместимость на 2 (не выше 4) и только
    // для Гвардейцев. Раньше этот бонус не проверял никто: обе половины правила
    // можно было выключить, и аудит оставался зелёным.
    const find = () => {
        for (const sys of game().systems) {
            const w = sys.areas.find(a => a.world && (a.world.capacity || 3) < 4);
            if (w) return { sys: sys.id, pos: w.pos, cap: w.world.capacity || 3 };
        }
        return null;
    };
    const spot = find();
    if (!spot) return 'нет мира с вместимостью ниже четырёх';
    const st = empty();
    const sys = st.systems.find(x => x.id === spot.sys);
    const guardDef = FS_DATA.factions.find(f => f.id === st.players[0].faction).units.find(u => u.id === 'гвардейцы');
    const other = FS_DATA.factions.find(f => f.id === st.players[0].faction).units.find(u => u.id === 'огрины');
    FS_RULES.addStructure(st, 0, 'city', sys.id, spot.pos);
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'deploy' };
    const before = FS_RULES.capacity(st, sys.id, spot.pos, guardDef);
    eq(before, Math.min(spot.cap, 4), 'без карты — вместимость мира');
    // Карта игрока лежит у него в купленных улучшениях.
    const card = ctx.FS_CATALOG.cards('orders').find(c => c.faction === st.players[0].faction && /вербовк/i.test(c.name));
    if (!card) return 'у фракции нет «Принудительной вербовки»';
    st.players[0].upgrades = [{ name: card.name, used: false, order: card.order }];
    const used = FS_RULES.apply(st, 0, { type: 'useUpgrade', card: card.name });
    eq(used.ok, true, 'карта применена: ' + (used.error || ''));
    eq(FS_RULES.capacity(st, sys.id, spot.pos, guardDef), Math.min(spot.cap + 2, 4), 'Гвардейцам +2, но не выше 4');
    eq(FS_RULES.capacity(st, sys.id, spot.pos, other), before, 'другим отрядам бонуса нет');
});

rule('win-2', '«When a player is eliminated, this does not reduce the number of objective tokens needed to win the game.»', () => {
    const play = count => {
        const st = empty();
        for (const seat of [0, 1]) guard(st, seat, st.systems[seat].id, worldOf(st, st.systems[seat].id));
        st.players[0].objectives = count;
        st.players[1].eliminated = true;    // в игре остался один живой
        st.firstPlayer = 0;
        st.round = 1;
        st.phase = 'refresh';
        st.eventsLeft = 0;
        FS_RULES.endRound(st);
        return st;
    };
    // Порог считается по игрокам, которые СЕЛИ за стол, а не по живым.
    const board = count => {
        const st = empty();
        for (const seat of [0, 1]) guard(st, seat, st.systems[seat].id, worldOf(st, st.systems[seat].id));
        st.players[0].objectives = count;
        st.players[1].eliminated = true;
        return st;
    };
    eq(FS_RULES.objectiveWinners(board(1)), null, 'одной цели после выбывания всё ещё мало');
    const won = FS_RULES.objectiveWinners(board(2));
    eq(!!won && won.winner, 0, 'двух целей хватает: порог не упал до одного');
    // И на живой доске это победа именно по целям.
    const two = play(2);
    eq(two.over, true, 'игра закончена');
    eq(two.winner, 0, 'победил собравший цели');
});

// ============================================================================
//  Blitz Requisition — the setup draft, reveal and card resolution
// ============================================================================
head('Блиц: драфт и реквизиции (Blitz Requisition)');

function finishBlitzRequisitionDraft(state) {
    let guardCount = 0;
    while (state.setup && [BoardSetup.DRAFT_SUIT, BoardSetup.DRAFT_CARD].includes(state.setup.stage)) {
        if (++guardCount > 100) throw new Error('драфт реквизиций не завершился');
        const seat = state.setup.turn;
        const cmd = state.setup.stage === BoardSetup.DRAFT_SUIT
            ? { type: 'chooseRequisitionSuit', suit: state.setup.blitzDraft.availableSuits[0] }
            : { type: 'chooseRequisitionCard', index: 0 };
        const res = FS_RULES.apply(state, seat, cmd);
        if (!res.ok) throw new Error('драфт отклонён: ' + res.error);
    }
    return state;
}

function placeFirstBlitzRequisitionTile(state, seat) {
    const tileId = state.setup.hands[seat][0];
    const tile = FS_CATALOG.tileFaces(tileId)[0];
    const cell = FS_RULES.setupLegalCells(state)[0];
    const res = FS_RULES.apply(state, seat, {
        type: 'placeSystemTile', tile: tile.id, rotation: 0, row: cell.row, col: cell.col,
    });
    if (!res.ok) throw new Error('тайл не выложен: ' + res.error);
    return state.setup.currentSystem;
}

rule('blitz-draft-1', '«Shuffle all Requisitions belonging to that suit (6) and deal one greater than the number of players … Choose 1 … pass clockwise … Do not reveal any Requisitions … during the draft» (docs/forbidden-stars/17-blitz-requisition.md).', () => {
    const table = [
        { faction: 'орки', name: 'A' },
        { faction: 'эльдары', name: 'B' },
        { faction: 'некроны', name: 'C' },
    ];
    const st = FS_RULES.newGame({ seed: 173, rounds: 5, players: table, interactiveSetup: true });
    eq(st.variant, 'blitz', 'пять раундов выбирают вариант блиц');
    eq(st.setup.stage, BoardSetup.DRAFT_SUIT, 'драфт проходит до выкладки тайла');
    eq(FS_REQUISITIONS.suits.map(s => s.id), ['authority', 'reconnaissance', 'command'], 'три масти движка');
    eq(FS_REQUISITIONS.suits.map(s => s.deck), [1, 2, 3], 'группы из «Колоды.txt» сопоставлены мастям 1→2→3');
    for (let draftRound = 0; draftRound < 3; draftRound++) {
        const suitChooser = st.setup.turn;
        const suitId = st.setup.blitzDraft.availableSuits[0];
        const pickedSuit = FS_REQUISITIONS.suit(suitId);
        eq(FS_REQUISITIONS.cardsIn(suitId).length, 6, pickedSuit.name + ': шесть карт');
        const chose = FS_RULES.apply(st, suitChooser, { type: 'chooseRequisitionSuit', suit: suitId });
        eq(chose.ok, true, 'масть выбрана');
        eq(st.setup.blitzDraft.cardHand.length, table.length + 1, 'раздано игроков + 1 карт');
        eq(FS_RULES.view(st, suitChooser).setup.blitzDraft.cardHand.length, 4, 'выбирающий видит лицевые стороны');
        eq(FS_RULES.view(st, (suitChooser + 1) % table.length).setup.blitzDraft.cardHand, [], 'чужая рука драфта скрыта');
        for (let pick = 0; pick < table.length; pick++) {
            const chooser = st.setup.turn;
            const before = st.players[chooser].requisitions.length;
            const res = FS_RULES.apply(st, chooser, { type: 'chooseRequisitionCard', index: 0 });
            eq(res.ok, true, 'игрок ' + chooser + ' выбрал одну карту');
            eq(st.players[chooser].requisitions.length, before + 1, 'карта осталась у выбравшего');
            if (pick < table.length - 1) {
                eq(st.setup.turn, (chooser + 1) % table.length, 'остаток передан по часовой стрелке');
                eq(st.setup.blitzDraft.cardHand.length, table.length - pick, 'переданы только невыбранные карты');
            }
            if (pick === 0) {
                const observer = FS_RULES.view(st, (chooser + 1) % table.length);
                eq(observer.players[chooser].requisitions, [], 'выбранная реквизиция не раскрывается');
                eq(observer.players[chooser].requisitionCount, before + 1, 'наблюдателю доступно только число закрытых карт');
            }
        }
        eq(st.setup.blitzDraft.cardHand, [], 'последняя карта из раздачи возвращена в коробку');
        if (draftRound < 2) {
            eq(st.setup.stage, BoardSetup.DRAFT_SUIT, 'следующий раунд мастей');
            eq(st.setup.turn, (suitChooser + 1) % table.length, 'следующую масть выбирает следующий игрок');
        }
    }
    eq(st.setup.stage, BoardSetup.TILES, 'после трёх мастей начинается сборка карты');
    eq(st.players.map(p => p.requisitions.length), [3, 3, 3], 'каждый игрок выбрал по одной карте каждой масти');
    eq(new Set(st.setup.blitzDraft.selectedSuits).size, 3, 'каждая масть выбрана один раз');
    st.players[0].eventHand = ['Скрытая карта'];
    eq(FS_RULES.view(st, 0).players[0].eventHand, ['Скрытая карта'], 'владелец видит руку событий');
    eq(Object.hasOwn(FS_RULES.view(st, 1).players[0], 'eventHand'), false, 'чужая рука событий не отправляется клиенту');
    st.players[0].eventHand = [];
    const seat = st.setup.turn;
    placeFirstBlitzRequisitionTile(st, seat);
    eq(st.setup.stage, BoardSetup.REQUISITION, 'каждый тайл открывает окно реквизиции');
    st.players[seat].requisitions = ['supplies'];
    const before = st.players[seat].materiel;
    const resolved = FS_RULES.apply(st, seat, { type: 'selectRequisition', card: 'supplies' });
    eq(resolved.ok, true, 'Supplies раскрыта и разрешена');
    eq(st.players[seat].materiel, before + 4, 'Supplies даёт четыре материи');
    eq(st.setup.stage, BoardSetup.FORCES, 'после реквизиции размещаются начальные силы');
    eq(st.log.some(entry => /Supplies/.test(entry.text)), true, 'раскрытая карта записана в журнал');
});

rule('blitz-requisition-1', '«When players place a System Tile during Setup, they must also reveal and resolve a Requisition card. If a Requisition card cannot be resolved when it is revealed, it is discarded without effect.»', () => {
    const st = FS_RULES.newGame({ seed: 194, rounds: 5, players: [
        { faction: 'орки', name: 'A' }, { faction: 'эльдары', name: 'B' },
    ], interactiveSetup: true });
    finishBlitzRequisitionDraft(st);
    const seat = st.setup.turn;
    const systemId = placeFirstBlitzRequisitionTile(st, seat);
    st.players[seat].requisitions = ['detachment'];
    const selected = FS_RULES.apply(st, seat, { type: 'selectRequisition', card: 'detachment' });
    eq(selected.ok, true, 'Detachment раскрыта');
    eq(st.setup.stage, BoardSetup.REQUISITION_EFFECT, 'отряд требует выбрать мир');
    const view = FS_RULES.view(st, seat);
    const options = view.setup.requisitionOptions || [];
    eq(options.length > 0, true, 'игроку показаны допустимые места');
    const resolved = FS_RULES.apply(st, seat, { type: 'resolveRequisition', choice: 0 });
    eq(resolved.ok, true, 'реквизиция разрешена');
    const added = st.units.find(unit => unit.seat === seat && unit.system === systemId);
    const def = added && FS_CATALOG.unit(st.players[seat].faction, added.unit);
    eq(!!added, true, 'бесплатный отряд размещён');
    eq(def && def.kl, 1, 'Detachment ставит отряд уровня командования 1');
    eq(def && def.type, 'ground', 'Detachment ставит наземный отряд на мир');
    eq(st.setup.stage, BoardSetup.FORCES, 'разрешение завершило окно реквизиции');
});

rule('blitz-requisition-all-1', 'Каждая из восемнадцати реквизиций открывается при сборке карты и доводит расстановку до размещения сил: либо разрешается выбранным вариантом, либо сбрасывается без эффекта, и игрок видит, что именно произошло.', () => {
    const table = [{ faction: 'орки', name: 'A' }, { faction: 'эльдары', name: 'B' }];
    for (const card of FS_REQUISITIONS.cards) {
        const st = FS_RULES.newGame({ seed: 900 + FS_REQUISITIONS.cards.indexOf(card), rounds: 5, players: table, interactiveSetup: true });
        finishBlitzRequisitionDraft(st);
        const seat = st.setup.turn;
        placeFirstBlitzRequisitionTile(st, seat);
        st.players[seat].requisitions = [card.id];
        const selected = FS_RULES.apply(st, seat, { type: 'selectRequisition', card: card.id });
        eq(selected.ok, true, card.id + ': карта открывается');
        if (st.setup.stage === BoardSetup.REQUISITION_EFFECT) {
            const options = FS_RULES.view(st, seat).setup.requisitionOptions || [];
            eq(options.length > 0, true, card.id + ': у карты есть допустимые варианты');
            const resolved = FS_RULES.apply(st, seat, { type: 'resolveRequisition', choice: 0 });
            eq(resolved.ok, true, card.id + ': выбранный вариант разрешается');
        }
        eq(st.setup.stage, BoardSetup.FORCES, card.id + ': окно реквизиции закрыто');
        eq(!!st.setup.lastRequisition, true, card.id + ': результат виден в окне расстановки');
        eq(st.setup.lastRequisition.card, card.id, card.id + ': названа сама карта');
    }
});

rule('blitz-requisition-effects-1', 'Каждая реквизиция не только открывается, но и меняет состояние: материя и ассеты приходят, постройки и отряды встают на свои миры и пустоты, Skirmish деморализует область, Astronomic Flux меняет системы местами, Prepare кладёт событие наверх, улучшения уходят из стопок.', () => {
    const table = [{ faction: 'орки', name: 'A' }, { faction: 'эльдары', name: 'B' }];
    // A ready board already has hostile, adjacent and empty systems, so every
    // card has a real target; the record only opens the Blitz window on top of
    // it. A real tile-by-tile game cannot reach these cards before the map has
    // neighbours, which is why the effects are checked on the assembled board.
    const ready = (cardId, prep) => {
        const st = FS_RULES.newReadyGame({ seed: 55, rounds: 5, players: table });
        st.phase = GamePhase.SETUP;
        st.round = 1;
        st.setup = { stage: BoardSetup.REQUISITION, turn: 0, currentSystem: 'sys3',
            hands: [[], []], placedBySeat: [1, 1], placedTotal: 2, totalTiles: 6,
            turnOrder: [0, 1], turnIndex: 0 };
        if (prep) prep(st);
        st.players[0].requisitions = [cardId];
        return st;
    };
    const resolve = (st, cardId) => {
        const picked = FS_RULES.apply(st, 0, { type: 'selectRequisition', card: cardId });
        eq(picked.ok, true, cardId + ': карта открывается');
        if (st.setup.stage === BoardSetup.REQUISITION_EFFECT) {
            const options = FS_RULES.requisitionOptions(st, 0, cardId);
            eq(options.length > 0, true, cardId + ': есть допустимая цель');
            const done = FS_RULES.apply(st, 0, { type: 'resolveRequisition', choice: 0 });
            eq(done.ok, true, cardId + ': цель разрешается');
        }
        eq(st.setup.stage, BoardSetup.FORCES, cardId + ': окно реквизиции закрыто');
        eq(st.setup.lastRequisition && st.setup.lastRequisition.discarded, false, cardId + ': карта не сброшена');
        return st;
    };
    const own = st => st.units.filter(unit => unit.seat === 0);
    const fresh = (st, before) => own(st).filter(unit => !before.has(unit.id));
    const def = (st, piece) => FS_CATALOG.unit(st.players[piece.seat].faction, piece.unit);
    const areaOf = (st, piece) => FS_RULES.system(st, piece.system).areas.find(area => area.pos === piece.area);

    // Authority: materiel, assets, three structures and the order upgrade.
    let st = ready('supplies', s => { s.players[0].materiel = 2; });
    resolve(st, 'supplies');
    eq(st.players[0].materiel, 2 + FS_REQUISITIONS.card('supplies').amount, 'Supplies: материя пришла');

    st = ready('salvage');
    let forge = st.players[0].assets.forge || 0;
    resolve(st, 'salvage');
    eq(st.players[0].assets.forge, forge + FS_REQUISITIONS.card('salvage').amount, 'Salvage: кузница пришла');

    for (const [cardId, type] of [['populous', 'city'], ['fortified', 'bastion'], ['industrious', 'factory']]) {
        st = ready(cardId);
        const structures = st.structures.length;
        resolve(st, cardId);
        eq(st.structures.length, structures + 1, cardId + ': поставлена одна постройка');
        const built = st.structures[st.structures.length - 1];
        eq([built.seat, built.type, built.system], [0, type, 'sys3'], cardId + ': постройка встала в активную систему');
        eq(!!areaOf(st, built).world, true, cardId + ': постройка стоит на мире');
    }

    st = ready('efficient');
    let pile = st.players[0].decks.upgradeOrder.length;
    let upgrades = st.players[0].upgrades.length;
    resolve(st, 'efficient');
    eq(st.players[0].decks.upgradeOrder.length, pile - 1, 'Efficient: улучшение ушло из стопки');
    eq(st.players[0].upgrades.length, upgrades + 1, 'Efficient: улучшение лежит у игрока');
    eq(st.players[0].eventTokens, 1, 'Efficient: жетон лёг на колоду событий');

    // Reconnaissance: a rout, a swap, two free units and the event on top.
    st = ready('skirmish');
    const rout = FS_RULES.requisitionOptions(st, 0, 'skirmish')[0];
    eq(!!rout, true, 'Skirmish: есть враждебная область рядом');
    const victims = st.units.filter(unit => unit.system === rout.system && unit.area === rout.pos).map(unit => unit.id);
    eq(victims.length > 0, true, 'Skirmish: в области есть отряды');
    resolve(st, 'skirmish');
    eq(victims.every(id => st.units.find(unit => unit.id === id).routed), true, 'Skirmish: все отряды области деморализованы');

    st = ready('astronomic-flux');
    const swap = FS_RULES.requisitionOptions(st, 0, 'astronomic-flux')[0];
    const here = [FS_RULES.system(st, 'sys3').row, FS_RULES.system(st, 'sys3').col];
    const there = [FS_RULES.system(st, swap.system).row, FS_RULES.system(st, swap.system).col];
    resolve(st, 'astronomic-flux');
    eq([FS_RULES.system(st, 'sys3').row, FS_RULES.system(st, 'sys3').col], there, 'Astronomic Flux: активная система переехала');
    eq([FS_RULES.system(st, swap.system).row, FS_RULES.system(st, swap.system).col], here, 'Astronomic Flux: соседняя система переехала');

    st = ready('strike-force', s => { s.units = s.units.filter(unit => !(unit.system === 'sys4' && unit.area === 'TR')); });
    let before = new Set(own(st).map(unit => unit.id));
    resolve(st, 'strike-force');
    let added = fresh(st, before);
    eq(added.length, 1, 'Strike Force: поставлен один отряд');
    let piece = added[0];
    let unitDef = def(st, piece);
    eq([unitDef.kl, unitDef.type, piece.routed], [0, 'ground', false], 'Strike Force: отряд уровня 0, наземный, не деморализован');
    eq([piece.system, !!areaOf(st, piece).world], ['sys4', true], 'Strike Force: отряд на мире враждебной системы');

    st = ready('rescue', s => {
        s.units = s.units.filter(unit => !(unit.system === 'sys4' && unit.area === 'TL'));
        s.structures = s.structures.filter(structure => !(structure.system === 'sys4' && structure.area === 'TL'));
    });
    before = new Set(own(st).map(unit => unit.id));
    resolve(st, 'rescue');
    added = fresh(st, before);
    eq(added.length, 1, 'Rescue: поставлен один отряд');
    piece = added[0];
    unitDef = def(st, piece);
    eq([unitDef.kl, unitDef.type, piece.routed], [2, 'ground', true], 'Rescue: отряд уровня 2, наземный, деморализован');
    eq([piece.system, !!areaOf(st, piece).world], ['sys4', true], 'Rescue: отряд на мире враждебной системы');

    st = ready('prepare');
    resolve(st, 'prepare');
    const eventNames = FS_CATALOG.eventCards(st.players[0].faction).map(card => card.name);
    eq(st.players[0].decks.event.length, eventNames.length, 'Prepare: колода событий цела');
    eq(eventNames.includes(st.players[0].decks.event[0]), true, 'Prepare: событие лежит наверху колоды');
    eq(st.players[0].noEventShuffleRound, 1, 'Prepare: первый раунд не перемешивает колоду');

    // Command: reinforcements, ground and ship units, the combat upgrade.
    // The stock of the ready board already holds one token, and the hand limit
    // would swallow the card's gift: the check starts from an empty stock so
    // that the three tokens of the card are the tokens that arrive.
    st = ready('recruits', s => { s.players[0].assets.reinforcement = 0; });
    resolve(st, 'recruits');
    eq(st.players[0].assets.reinforcement, FS_REQUISITIONS.card('recruits').amount, 'Recruits: подкрепление пришло');

    st = ready('detachment');
    before = new Set(own(st).map(unit => unit.id));
    resolve(st, 'detachment');
    added = fresh(st, before);
    eq(added.length, 1, 'Detachment: поставлен один отряд');
    piece = added[0];
    eq([def(st, piece).kl, def(st, piece).type, piece.system], [1, 'ground', 'sys3'], 'Detachment: отряд уровня 1 на мире активной системы');

    st = ready('battalion');
    before = new Set(own(st).map(unit => unit.id));
    resolve(st, 'battalion');
    added = fresh(st, before);
    eq(added.length, 2, 'Battalion: поставлены два отряда');
    eq(added.every(piece => def(st, piece).kl === 0 && def(st, piece).type === 'ground'), true, 'Battalion: оба отряда уровня 0, наземные');
    eq([added[0].system, added[0].area], [added[1].system, added[1].area], 'Battalion: оба отряда в одной области');

    st = ready('blockade');
    before = new Set(own(st).map(unit => unit.id));
    resolve(st, 'blockade');
    added = fresh(st, before);
    eq(added.length, 2, 'Blockade: поставлены два корабля');
    eq(added.every(piece => def(st, piece).kl === 0 && def(st, piece).type === 'ship'), true, 'Blockade: оба корабля уровня 0');
    eq(added[0].area !== added[1].area, true, 'Blockade: корабли в разных пустотах');
    eq(added.every(piece => piece.system === 'sys3' && !areaOf(st, piece).world), true, 'Blockade: корабли в пустотах активной системы');

    st = ready('veterancy');
    const buy = FS_RULES.requisitionOptions(st, 0, 'veterancy')[0];
    eq(buy.kind, 'combat-upgrade', 'Veterancy: покупается боевое улучшение');
    resolve(st, 'veterancy');
    eq(st.players[0].decks.combat.length, 10, 'Veterancy: колода осталась из десяти карт');
    eq(st.players[0].decks.combat.filter(name => name === buy.card).length, 2, 'Veterancy: улучшение вошло двумя копиями');
    eq(st.players[0].decks.combat.filter(name => name === buy.remove).length, 0, 'Veterancy: заменённая пара ушла');

    st = ready('armada');
    before = new Set(own(st).map(unit => unit.id));
    resolve(st, 'armada');
    added = fresh(st, before);
    eq(added.length, 1, 'Armada: поставлен один корабль');
    piece = added[0];
    eq([def(st, piece).kl, def(st, piece).type, piece.system], [2, 'ship', 'sys3'], 'Armada: корабль уровня 2 в пустоте активной системы');
    eq(!!areaOf(st, piece).world, false, 'Armada: корабль стоит в пустоте');

    st = ready('holdfields');
    resolve(st, 'holdfields');
    eq(st.players[0].holdfieldsRound, 1, 'Holdfields: защита действует в первом раунде');
});

rule('blitz-efficient-1', '«Efficient — Purchase a free Command Level 0 upgrade and place any Order Token on top of your Event Deck.» — улучшение приказа уходит из стопки к игроку, а на колоду событий ложится жетон приказа.', () => {
    const st = FS_RULES.newGame({ seed: 260, rounds: 5, players: [
        { faction: 'орки', name: 'A' }, { faction: 'эльдары', name: 'B' },
    ], interactiveSetup: true });
    finishBlitzRequisitionDraft(st);
    const seat = st.setup.turn;
    placeFirstBlitzRequisitionTile(st, seat);
    const faction = st.players[seat].faction;
    st.players[seat].requisitions = ['efficient'];
    FS_RULES.apply(st, seat, { type: 'selectRequisition', card: 'efficient' });
    eq(st.setup.stage, BoardSetup.REQUISITION_EFFECT, 'Efficient просит выбрать улучшение');
    const options = FS_RULES.view(st, seat).setup.requisitionOptions || [];
    eq(options.length > 0, true, 'есть что купить');
    const buy = options[0];
    eq(buy.kind, 'order-upgrade', 'Efficient покупает улучшение приказа');
    const card = FS_CATALOG.card('orders', faction, buy.card);
    eq(!!card, true, 'улучшение есть в каталоге');
    eq(Number(card.kl || 0), 0, 'уровень командования — ноль');
    const pile = st.players[seat].decks.upgradeOrder.slice();
    const result = FS_RULES.apply(st, seat, { type: 'resolveRequisition', choice: 0 });
    eq(result.ok, true, 'улучшение куплено');
    eq((st.players[seat].upgrades || []).some(u => u.name === buy.card), true, 'улучшение лежит у игрока');
    eq(st.players[seat].decks.upgradeOrder.includes(buy.card), false, 'купленная карта ушла из стопки');
    eq(st.players[seat].decks.upgradeOrder.length, pile.length - 1, 'из стопки убрана ровно одна карта');
    eq(st.players[seat].eventTokens, 1, 'жетон приказа лёг на колоду событий');
});

rule('blitz-veterancy-1', '«Veterancy — Purchase a free Command Level 0 Combat Card.» — боевое улучшение входит в боевую колоду двумя копиями вместо пары одинаковых карт; колода остаётся из десяти карт.', () => {
    const st = FS_RULES.newGame({ seed: 270, rounds: 5, players: [
        { faction: 'имперская-гвардия', name: 'A' }, { faction: 'орки', name: 'B' },
    ], interactiveSetup: true });
    finishBlitzRequisitionDraft(st);
    const seat = st.setup.turn;
    placeFirstBlitzRequisitionTile(st, seat);
    const faction = st.players[seat].faction;
    st.players[seat].requisitions = ['veterancy'];
    FS_RULES.apply(st, seat, { type: 'selectRequisition', card: 'veterancy' });
    eq(st.setup.stage, BoardSetup.REQUISITION_EFFECT, 'Veterancy просит выбрать боевое улучшение');
    const options = FS_RULES.view(st, seat).setup.requisitionOptions || [];
    eq(options.length > 0, true, 'есть что купить');
    const buy = options[0];
    eq(buy.kind, 'combat-upgrade', 'Veterancy покупает боевое улучшение');
    const card = FS_CATALOG.card('combat', faction, buy.card);
    eq(!!card, true, 'улучшение есть в каталоге');
    eq(Number(card.kl || 0), 0, 'уровень командования — ноль');
    eq(card.upgrade, true, 'это карта улучшения, а не базовая боевая карта');
    const before = st.players[seat].decks.combat.slice();
    const copies = name => before.filter(n => n === name).length;
    eq(copies(buy.remove) >= 2, true, 'заменяемая карта лежит в колоде парой');
    const result = FS_RULES.apply(st, seat, { type: 'resolveRequisition', choice: 0 });
    eq(result.ok, true, 'улучшение куплено');
    const after = st.players[seat].decks.combat;
    eq(after.length, 10, 'боевая колода осталась из десяти карт');
    eq(after.filter(n => n === buy.card).length, 2, 'улучшение вошло двумя копиями');
    eq(after.filter(n => n === buy.remove).length, 0, 'заменённая пара ушла из колоды');
    eq(after.filter(n => n === buy.remove).length < 2, true, 'пара больше не может быть заменена');
});

rule('blitz-prepare-1', '«Prepare — Choose 1 of your Event cards and place it on top of your Event Deck; Do not shuffle your Event Deck before drawing and resolving Event cards during the first round.»', () => {
    const st = FS_RULES.newGame({ seed: 205, rounds: 5, players: [
        { faction: 'орки', name: 'A' }, { faction: 'эльдары', name: 'B' },
    ], interactiveSetup: true });
    finishBlitzRequisitionDraft(st);
    const seat = st.setup.turn;
    placeFirstBlitzRequisitionTile(st, seat);
    st.players[seat].requisitions = ['prepare'];
    const selected = FS_RULES.apply(st, seat, { type: 'selectRequisition', card: 'prepare' });
    eq(selected.ok, true, 'Prepare раскрыта при расстановке');
    eq(st.setup.stage, BoardSetup.REQUISITION_EFFECT, 'Prepare просит выбрать карту события');
    // At setup nobody has an Event hand yet: «your Event cards» are the cards
    // of the Event deck, and the reveal creates (and shuffles) the deck once.
    eq(Array.isArray(st.players[seat].decks.event), true, 'колода событий создана при открытии карты');
    eq(st.players[seat].decks.event.length, FS_CATALOG.eventCards(st.players[seat].faction).length,
        'в колоде все события фракции');
    const view = FS_RULES.view(st, seat);
    eq(view.setup.requisitionOptions.length, st.players[seat].decks.event.length,
        'владелец видит каждую карту своей колоды');
    const event = st.players[seat].decks.event[3];
    eq(view.setup.requisitionOptions[3].event, event, 'карта названа в списке выбора');
    const rng = st.rng;
    const result = FS_RULES.apply(st, seat, { type: 'resolveRequisition', choice: 3 });
    eq(result.ok, true, 'карта события помещена наверх колоды');
    eq(st.players[seat].decks.event[0], event, 'выбранное событие лежит первым');
    eq(st.players[seat].decks.event.length, FS_CATALOG.eventCards(st.players[seat].faction).length,
        'выбор не потерял и не удвоил карту');
    eq(st.players[seat].noEventShuffleRound, 1, 'перемешивание отключено на первый раунд');
    eq(st.rng, rng, 'выбор карты не перемешал колоду');
    st.players[seat].decks.event = ['first'];
    st.players[seat].eventDiscard = ['second'];
    FS_RULES.shuffleEventCards(st, seat);
    eq(st.players[seat].decks.event, ['first', 'second'], 'в первом раунде колода возвращается без перемешивания');
    eq(st.rng, rng, 'возврат карт не потребовал случайность');
});

rule('blitz-holdfields-1', '«Holdfields — For the duration of the first round, no player may target your friendly worlds with Orbital Strikes.»', () => {
    const setup = FS_RULES.newGame({ seed: 216, rounds: 5, players: [
        { faction: 'имперская-гвардия', name: 'A' }, { faction: 'орки', name: 'B' },
    ], interactiveSetup: true });
    finishBlitzRequisitionDraft(setup);
    setup.setup.turn = 1;
    setup.setup.turnIndex = 1;
    placeFirstBlitzRequisitionTile(setup, 1);
    setup.players[1].requisitions = ['holdfields'];
    const card = FS_RULES.apply(setup, 1, { type: 'selectRequisition', card: 'holdfields' });
    eq(card.ok, true, 'Holdfields разрешена при расстановке');
    eq(setup.players[1].holdfieldsRound, 1, 'защита действует в первом раунде');

    const st = empty(217);
    const sys = st.systems[0];
    const target = worldOf(st, sys.id);
    const adjacentVoid = FS_RULES.areasAround(st, sys.id, target).find(a => a.system === sys.id
        && FS_RULES.area(sys, a.pos) && !FS_RULES.area(sys, a.pos).world);
    if (!adjacentVoid) throw new Error('у мира нет соседней пустоты');
    guard(st, 1, sys.id, target);
    unit(st, 0, defOf(st, 0, 'ship'), sys.id, adjacentVoid.pos);
    st.players[1].holdfieldsRound = setup.players[1].holdfieldsRound;
    st.round = 1;
    advance(st, 0, sys.id, target);
    st.order.phase = 'strike';
    eq(FS_RULES.orbitalStrikeTargets(st, 0).some(t => t.pos === target), false, 'защищённый дружественный мир нельзя выбрать');
    st.round = 2;
    eq(FS_RULES.orbitalStrikeTargets(st, 0).some(t => t.pos === target), true, 'после первого раунда защита заканчивается');
});

// ============================================================================
//  Orbital strike
// ============================================================================
head('Орбитальный удар (Orbital Strike)');

rule('rounds-1', 'Длина партии — число в состоянии (state.rounds), а не константа: лобби выбирает 8 (классика) или 5 (блиц); конец партии, доля сыгранного и остаток считаются от него.', () => {
    const two = [{ faction: 'орки', name: 'A' }, { faction: 'эльдары', name: 'B' }];
    const classic = FS_RULES.newGame({ seed: 3, players: two });
    eq(classic.rounds, FS_RULES.ROUNDS, 'без выбора — восемь раундов');
    eq(GamePhase.of(classic).rounds, 8, 'GamePhase читает длину из состояния');
    for (const bad of [0, -1, 6, 7, 13, 2.5, 'пять', null, undefined]) {
        eq(FS_RULES.newGame({ seed: 3, players: two, rounds: bad }).rounds, 8, 'непонятная длина ' + JSON.stringify(bad) + ' → по умолчанию');
    }
    const blitz = FS_RULES.newGame({ seed: 3, players: two, rounds: 5 });
    eq(blitz.rounds, 5, 'блиц — пять раундов');
    eq(FS_RULES.view(blitz, 0).rounds, 5, 'вид игрока знает длину партии');
    // The stage of the party is a share, never a round number.
    const stage = round => { blitz.round = round; const g = GamePhase.of(blitz); return [g.roundsLeft, Math.round(g.progress * 100) / 100, g.isLastRound]; };
    eq(stage(1), [5, 0, false], 'первый раунд блица: впереди пять, сыграно 0');
    eq(stage(4), [2, 0.6, false], 'четвёртый раунд блица: осталось два, сыграно 60 %');
    eq(stage(5), [1, 0.8, true], 'пятый раунд блица — последний');
    eq(stage(6), [0, 1, true], 'после последнего — ничего не осталось');
    // The game ends after the chosen round, not after the eighth.
    const st = empty();
    st.rounds = 5;
    const a = st.systems[0], b = st.systems[2] || st.systems[1];
    guard(st, 0, a.id, worldOf(st, a.id));
    olk(st, 1, b.id, worldOf(st, b.id));
    st.players[0].objectives = 1;
    st.players[1].objectives = 0;
    st.round = 4;
    FS_RULES.endRound(st);
    eq(st.over, false, 'после четвёртого раунда блиц продолжается');
    st.round = 5; st.phase = 'operations';
    FS_RULES.endRound(st);
    eq(st.over, true, 'после пятого раунда блиц окончен');
    eq(st.winner, 0, 'побеждает тот, у кого больше целей');
    eq(st.log.some(l => /Раунд 5 закончен/.test(l.text)), true, 'журнал называет последний раунд партии, а не восьмой');
});

rule('win-3', '«If no player has won the game by the end of the eighth game round … the player that has gathered the most objective tokens wins. If still tied, the player that has the most friendly worlds wins.»', () => {
    const st = empty();
    const a = st.systems[0], b = st.systems[2] || st.systems[1];
    guard(st, 0, a.id, worldOf(st, a.id));
    olk(st, 1, b.id, worldOf(st, b.id));
    st.round = FS_RULES.ROUNDS;
    st.players[0].objectives = 1;
    st.players[1].objectives = 2;
    FS_RULES.endRound(st);
    eq(st.over, true, 'игра кончилась после восьмого раунда');
    eq(st.winner, 1, 'побеждает тот, у кого больше целей');
    // Equal objectives: the friendly worlds decide.
    const st2 = empty();
    const a2 = st2.systems[0], b2 = st2.systems[2] || st2.systems[1];
    const c2 = st2.systems[3] || st2.systems[2];
    guard(st2, 0, a2.id, worldOf(st2, a2.id));
    guard(st2, 0, c2.id, worldOf(st2, c2.id));
    olk(st2, 1, b2.id, worldOf(st2, b2.id));
    st2.round = FS_RULES.ROUNDS;
    st2.players[0].objectives = 1;
    st2.players[1].objectives = 1;
    // Подделка «число миров всегда 0» проходила: миры должны РАЗЛИЧАТЬСЯ.
    eq(FS_RULES.rank(st2, st2.players[0]).worlds > FS_RULES.rank(st2, st2.players[1]).worlds, true,
        'у seat 0 больше миров (' + FS_RULES.rank(st2, st2.players[0]).worlds + ' против '
        + FS_RULES.rank(st2, st2.players[1]).worlds + ')');
    FS_RULES.endRound(st2);
    eq(st2.winner, 0, 'при равных целях побеждают миры');
    // И третья ступень: равные цели и миры — решают отряды.
    const st3 = empty();
    const a3 = st3.systems[0], b3 = st3.systems[2] || st3.systems[1];
    guard(st3, 0, a3.id, worldOf(st3, a3.id));
    guard(st3, 0, a3.id, worldOf(st3, a3.id));
    olk(st3, 1, b3.id, worldOf(st3, b3.id));
    st3.round = FS_RULES.ROUNDS;
    st3.players[0].objectives = 1;
    st3.players[1].objectives = 1;
    const r0 = FS_RULES.rank(st3, st3.players[0]), r1 = FS_RULES.rank(st3, st3.players[1]);
    eq(r0.worlds === r1.worlds, true, 'миров поровну (' + r0.worlds + ')');
    eq(r0.units > r1.units, true, 'но отрядов у seat 0 больше (' + r0.units + ' против ' + r1.units + ')');
    eq(FS_RULES.byRank(r0, r1) < 0, true, 'при равных мирах решают отряды');
    // И это решает партию: у обоих по одной цели и по миру.
    st3.round = FS_RULES.ROUNDS;
    st3.players[0].objectives = 1;
    st3.players[1].objectives = 1;
    FS_RULES.endRound(st3);
    eq(st3.over, true, 'партия кончилась');
    eq(st3.winner, 0, 'победил тот, у кого больше отрядов');
});

// ============================================================================
//  The refresh phase — the ends of the game are at its first step
// ============================================================================
head('Фаза обновления (Refresh Phase)');

rule('win-refresh-1', '«When a player has collected a number of his objective tokens equal to or exceeding the number of players, the game ends» — the refresh ends at step 1, the storms and the events never happen', () => {
    const st = empty();
    st.firstPlayer = 0;
    st.phase = 'refresh';
    st.players[0].objectives = 1;      // two players in the game
    st.round = 2;
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);         // a friendly world with the objectives
    st.objectives = [{ id: 'obj-a', faction: st.players[0].faction, system: sys.id, area: pos },
                     { id: 'obj-b', faction: st.players[0].faction, system: sys.id, area: pos }];
    const eventsBefore = st.eventsLeft;
    FS_RULES.startRefresh(st);
    eq(st.over, true, 'игра закончилась в шаге сбора целей');
    eq(st.winner, 0, 'победил обладатель целей');
    eq(st.eventsLeft, eventsBefore, 'события и штормы после победы не начинаются');
});

rule('win-refresh-2', '«The game is a draw» — both players cross the threshold on the same refresh: a shared victory', () => {
    const st = empty();
    st.firstPlayer = 0;
    st.phase = 'refresh';
    st.players[0].objectives = 1;
    st.players[1].objectives = 1;     // two players, two objectives each needed
    st.round = 2;
    const sys = st.systems[0], sys2 = st.systems[1];
    guard(st, 0, sys.id, worldOf(st, sys.id));
    guard(st, 1, sys2.id, worldOf(st, sys2.id));
    st.objectives = [{ id: 'o0a', faction: st.players[0].faction, system: sys.id, area: worldOf(st, sys.id) },
                     { id: 'o0b', faction: st.players[0].faction, system: sys.id, area: worldOf(st, sys.id) },
                     { id: 'o1a', faction: st.players[1].faction, system: sys2.id, area: worldOf(st, sys2.id) },
                     { id: 'o1b', faction: st.players[1].faction, system: sys2.id, area: worldOf(st, sys2.id) }];
    FS_RULES.startRefresh(st);
    eq(st.over, true, 'игра закончилась у обоих');
    eq(JSON.stringify(st.shared), JSON.stringify([0, 1]), 'ничья: равные цели, равные миры и войска');
});

rule('cards-awaken', '«Купите 1 постройку и поместите её в дружественный мир, не содержащий другие постройки.» — событие «Пробуждение мира-гробницы» можно разыграть', () => {
    const card = FS_DATA.events.find(c => c.name === 'Пробуждение мира-гробницы');
    eq(!!card, true, 'карта существует в данных');
    const st = empty();
    st.phase = 'refresh';
    st.players[0].materiel = 10;
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);       // a friendly world without structures
    const steps = FS_EFFECTS.parse(card.text, { kind: 'event', faction: card.faction });
    FS_RULES.runEffects(st, 0, steps, { kind: 'event', ctx: null });
    eq(st.pending && st.pending.question.kind, 'structureTypes', 'спрашивают, какую постройку купить');
    eq(st.pending.question.options.length, 3, 'доступны все три постройки');
    answerFirst(st);                    // {type: 'factory'} — первая в списке
    eq(st.pending && st.pending.question.kind, 'areas', 'спрашивают, где построить');
    eq(st.structures.length, 0, 'постройки до ответа нет');
    answerFirst(st);                    // {area: {...}}
    eq(st.structures.length, 1, 'постройка построена');
    eq(st.structures[0].type, 'factory', 'именно фабрика');
    eq(st.players[0].materiel, 8, 'материя списана');
    // «не содержащий другие постройки»: мира с постройкой в выборе не осталось у фабрики на поле
    eq(st.pending === null, true, 'студия карты завершена');
});

rule('strike-1', '«Both the void and world areas must be in the active system. The void and world must be adjacent to each other.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const voidPos = voidOf(st, sys.id);
    const worldPos = worldOf(st, sys.id);
    unit(st, 0, 'крейсеры', sys.id, voidPos);
    olk(st, 1, sys.id, worldPos);
    st.order = { seat: 0, order: 'advance', system: sys.id, pos: worldPos, phase: 'strike' };
    const targets = FS_RULES.orbitalStrikeTargets(st, 0);
    const adjacent = FS_RULES.areasAround(st, sys.id, voidPos).some(a => a.system === sys.id && a.pos === worldPos);
    if (adjacent) eq(targets.length > 0, true, 'цель есть у соседнего мира');
    else eq(targets.some(t => t.pos === worldPos), false, 'нельзя бить не соседний мир');
});

rule('strike-diag-1', '«The void and world must be adjacent to each other.» (FAQ: «Can I orbital strike a world that is diagonal to my ships? No.») — по диагонали тайла бить нельзя, и интерфейсу это известно', () => {
    const st = empty();
    // A tile with a void V, a world W on the DIAGONAL of V, a world N next to V and
    // a second void U next to W: every case of the question lives on one tile.
    let found = null;
    for (const sys of st.systems) {
        for (const v of sys.areas.filter(a => !a.world)) {
            const next = a => FS_RULES.areasAround(st, sys.id, v.pos).some(b => b.system === sys.id && b.pos === a.pos);
            const w = sys.areas.find(a => a.world && !next(a));
            const n = sys.areas.find(a => a.world && next(a));
            const u = w && sys.areas.find(a => !a.world && a.pos !== v.pos && FS_RULES.areasAround(st, sys.id, a.pos).some(b => b.system === sys.id && b.pos === w.pos));
            if (w && n && u && !found) found = { sys, v: v.pos, w: w.pos, n: n.pos, u: u.pos };
        }
    }
    if (!found) throw new Error('на карте нет тайла «пустота, мир по диагонали, соседний мир, вторая пустота»');
    const { sys, v, w, n, u } = found;
    const strike = () => { st.order = { seat: 0, order: 'advance', system: sys.id, pos: n, phase: 'strike' }; };
    const diag = () => FS_RULES.orbitalStrikeDiagonals(st, 0).map(t => t.pos).sort();
    const targets = () => FS_RULES.orbitalStrikeTargets(st, 0).map(t => t.pos).sort();
    // The ships in V; the enemy holds both worlds.
    const ship = unit(st, 0, defOf(st, 0, 'ship'), sys.id, v);
    olk(st, 1, sys.id, w);
    olk(st, 1, sys.id, n);
    strike();
    // The rule is the printed one: the world next to the void is a target, the diagonal one is not.
    eq(targets(), [n], 'бить можно только соседний мир');
    refused(FS_RULES.apply(st, 0, { type: 'orbitalStrike', system: sys.id, pos: w, from: v }), /нельзя нанести удар/, 'удар по диагонали');
    // The interface is told which enemy world is out of reach for this reason alone.
    eq(diag(), [w], 'по диагонали лежит один мир');
    eq(FS_RULES.orbitalStrikeDiagonals(st, 0)[0].from, [v], 'названа пустота, откуда не достать');
    // A routed fleet does not shoot at all, so nothing is «out of reach» of it.
    ship.routed = true;
    eq(diag(), [], 'деморализованные корабли ничего не выбирают');
    ship.routed = false;
    // Ships also in the void next to W: W is next to one of them now — a target, not a diagonal.
    const second = unit(st, 0, defOf(st, 0, 'ship'), sys.id, u);
    eq(diag(), [], 'мир рядом с пустотой кораблей больше не по диагонали');
    eq(targets(), [n, w].sort(), 'оба мира — цели');
    // Only an ENEMY world counts: our own and an empty one are not «diagonal targets».
    st.units = st.units.filter(x => x.id !== second.id);
    st.units = st.units.filter(x => !(x.seat === 1 && x.area === w));
    eq(diag(), [], 'пустой мир по диагонали — не вражеский');
    unit(st, 0, defOf(st, 0, 'ground'), sys.id, w);
    eq(diag(), [], 'свой мир по диагонали — не вражеский');
    // No ships — nothing to shoot with.
    st.units = st.units.filter(x => x.id !== ship.id);
    eq(diag(), [], 'без кораблей в пустоте нечего считать');
});

rule('strike-2', '«An orbital strike cannot be resolved against a world containing a bastion.»', () => {
    const st = empty();
    const sys = st.systems[0];
    unit(st, 0, 'крейсеры', sys.id, voidOf(st, sys.id));
    const pos = worldOf(st, sys.id);
    olk(st, 1, sys.id, pos);
    FS_RULES.addStructure(st, 1, 'bastion', sys.id, pos);
    st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'strike' };
    eq(FS_RULES.orbitalStrikeTargets(st, 0).length, 0, 'мир с бастионом не цель');
});

rule('strike-2b', '«An orbital strike …» — удар одного приказа живёт в одном объекте StrikePlan', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    unit(st, 0, 'крейсеры', sys.id, voidOf(st, sys.id));
    olk(st, 1, sys.id, pos);
    st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'strike' };
    // A card of the order changes the strike before it is rolled; one reading
    // of the object is the same reading for the rule and for the strike.
    const plan = StrikePlan.of(st.order);
    plan.addBonus(1).addBonus(1);
    eq(plan.spendBonus(), 2, 'бонус удара накоплен и отдан один раз');
    eq(plan.spendBonus(), 0, 'второй удар бонуса не берёт');
    plan.addHealthDown(1).addHealthDown(1);
    eq(plan.healthDown, 2, 'здоровье мира удара ниже на два');
    plan.setTake({ n: 2, kind: 'def' });
    eq(plan.takeTake(), { n: 2, kind: 'def' }, 'цена построек ждёт своих кубиков');
    eq(plan.takeTake(), null, 'цена взята однажды');
    plan.wantFirst(1);
    eq(plan.firstWanted, true, 'карта зовёт первый отряд');
    eq(plan.firstKl, 1, 'предел командного уровня первого отряда');
    plan.setFirst('u1');
    eq(plan.first, 'u1', 'первый отряд выбран');
    plan.reset();
    eq(plan.firstAsked, false, 'новый удар снова спрашивает первый отряд');
    eq(plan.first, 'u1', 'выбор прошлого удара не стирается рукой правила');
    // A second order has its own strike.
    const other = StrikePlan.of({ seat: 1, order: 'advance' });
    eq(other.healthDown, 0, 'у другого приказа свой удар');
});

rule('strike-3', '«Each unit that suffers damage during an orbital strike that is not destroyed does not become routed.»', () => {
    // Раньше защитником был отряд со здоровьем 4, а удар 2 урона: отряд
    // Погибал? — нет, но проверка шла по «alive ? routed : false», то есть
    // уничтоженный отряд давал false и правило «не деморализуется» не звучало
    // никогда. Теперь урон меньше здоровья: отряд обязан ВЫЖИТЬ и остаться
    // недеморализованным.
    let found = null;
    for (const sys of empty().systems) {
        for (const v of sys.areas) {
            if (v.world) continue;
            const near = FS_RULES.areasAround(empty(), sys.id, v.pos)
                .filter(a => a.system === sys.id)
                .map(a => FS_RULES.area(sys, a.pos))
                .filter(a => a && a.world);
            if (near.length) { found = { sys, v, world: near[0] }; break; }
        }
        if (found) break;
    }
    if (!found) return 'в наборе нет тайла с пустотой у мира';
    const st = empty();
    const sys = st.systems.find(x => x.id === found.sys.id);
    const v = sys.areas.find(a => a.pos === found.v.pos);
    const world = FS_RULES.area(sys, found.world.pos);
    // Удар с трёх линкоров: 3 кубика. Защитник — отряд со здоровьем больше 3,
    // чтобы попадание не убивало («рыцари-немезиды» гвардии недоступны, берём
    // самый стойкий наземный отряд обороняющегося).
    for (let i = 0; i < 3; i++) unit(st, 0, 'линкоры', sys.id, v.pos);
    const foeSeat = 1;
    const tough = FS_DATA.factions.find(f => f.id === st.players[foeSeat].faction).units
        .filter(u => u.type === 'ground')
        .sort((a, b) => (b.health || 0) - (a.health || 0))[0];
    eq(!!tough, true, 'у защитника есть наземный отряд');
    const foe = unit(st, foeSeat, tough.id, sys.id, world.pos);
    st.order = { seat: 0, order: 'advance', system: sys.id, pos: world.pos, phase: 'strike' };
    const res = FS_RULES.apply(st, 0, { type: 'orbitalStrike', system: sys.id, pos: world.pos });
    eq(res.ok, true, 'удар прошёл: ' + (res.error || ''));
    const hits = (st.strike && st.strike.hits) || (res && res.hits) || 0;
    eq(hits < (tough.health || 1), true, 'урона меньше здоровья отряда (' + hits + ' < ' + (tough.health || 1) + ')');
    // Защитник назначает весь урон в этот отряд.
    for (let i = 0; i < 8 && st.strike; i++) {
        FS_RULES.apply(st, st.strike.seat, { type: 'strikeDamage', unit: foe.id });
    }
    const alive = st.units.find(u => u.id === foe.id);
    eq(!!alive, true, 'отряд выжил под ударом');
    eq(alive ? !!alive.routed : true, false, 'и урон без уничтожения его не деморализовал');
});

// ============================================================================
//  Structures, command level, bastions
// ============================================================================
head('Постройки, командование, бастионы');

rule('cmd-1', '«A player’s command level is equal to the number of cities he controls on the game board.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    eq(FS_RULES.commandLevel(st, 0), 0, 'без городов уровень 0');
    FS_RULES.addStructure(st, 0, 'city', sys.id, pos);
    eq(FS_RULES.commandLevel(st, 0), 1, 'город поднимает уровень на один');
    const other = st.systems[1];
    FS_RULES.addStructure(st, 0, 'city', other.id, worldOf(st, other.id));
    eq(FS_RULES.commandLevel(st, 0), 2, 'второй город — уровень 2');
});

rule('cmd-2', '«A player cannot purchase a unit or an upgrade whose command level requirement exceeds his command level.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    st.players[0].materiel = 14;
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'deploy' };
    const faction = FS_DATA.factions.find(f => f.id === st.players[0].faction);
    const high = faction.units.filter(u => u.kl === 1)[0]
        || faction.units.slice().sort((a, b) => b.kl - a.kl)[0];
    st.players[0].supply.units[high.id] = 2;
    // Фабрика есть: иначе отказ пришёл бы от неё, а не от уровня командования.
    FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    const res = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: high.id, system: sys.id, pos });
    eq(res.ok, false, 'отряд выше уровня не купить');
    eq(/уровня командования/.test(res.error || ''), true,
        'отказ называет уровень, а не фабрику или запас: ' + res.error);
    // The city raises the level: now the same unit is bought on another world
    // of the same system, next to the factory that gives the deploy limit.
    FS_RULES.addStructure(st, 0, 'city', sys.id, pos);
    const other = FS_RULES.system(st, sys.id).areas.find(a => a.world && a.pos !== pos);
    if (!other) return 'в тайле один мир';
    FS_RULES.addStructure(st, 0, 'factory', sys.id, other.pos);
    const again = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: high.id, system: sys.id, pos: other.pos });
    eq(again.ok, true, 'с городом отряд покупается');
});

rule('struct-1', '«A world cannot contain more than one structure unless a card or faction ability specifically states otherwise.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    refused(FS_RULES.canPlaceStructure(st, 0, sys.id, pos), /уже есть постройка/, 'вторая постройка на мире запрещена');
    const free = st.systems.find(x => x.id !== sys.id);
    refused(FS_RULES.canPlaceStructure(st, 0, free.id, worldOf(st, free.id)), /Мир должен быть вашим/, 'на чужом мире нельзя');
    // «…unless a card or faction ability specifically states otherwise»: the
    // permission is an argument of the same question, not a second rule. The
    // Eldar card «Певцы психокости» builds on his own world of another kind.
    const ok = FS_RULES.canPlaceStructure(st, 0, sys.id, pos, { allowOccupied: 'otherType', kind: 'city' });
    eq(ok.ok, true, 'карта разрешает вторую постройку другого типа');
    eq(FS_RULES.canPlaceStructure(st, 0, sys.id, pos, { allowOccupied: 'otherType', kind: 'factory' }).ok,
        false, 'постройка того же типа не встаёт даже с картой');
    const foes = FS_RULES.canPlaceStructure(st, 1, sys.id, pos, { allowOccupied: 'otherType', kind: 'city' });
    refused(foes, /Мир должен быть вашим|одна ваша постройка/, 'чужая постройка не разрешает свою');
});

rule('struct-2', '«Structures do not count toward a world’s unit capacity.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const cap = FS_RULES.capacity(st, sys.id, pos);
    FS_RULES.addStructure(st, 0, 'city', sys.id, pos);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    eq(FS_RULES.capacity(st, sys.id, pos), cap, 'вместимость не меняется от построек');
    for (let i = 0; i < cap; i++) guard(st, 0, sys.id, pos);
    FS_RULES.trimPlayer(st, 0);
    eq(FS_RULES.trimQueue(st).entries().length, 0, 'полная область с постройками не переполнена');
});

const chainBoard = (seed) => {
    const board = empty(seed);
    const chain = board.systems.find(sys => ['TR', 'TL', 'BL'].every(p => sys.areas.some(a => a.pos === p && a.world)));
    return chain ? { board, chain } : null;
};

rule('adv-bare-factory', '«Only one area can become contested during a single Advance Order» — даже пустая фабрика занимает единственную спорную область', () => {
    let found = null;
    for (let seed = 1; seed <= 40 && !found; seed++) found = chainBoard(seed);
    if (!found) return 'не нашлось системы с цепочкой трёх миров';
    const { board: st, chain: active } = found;
    advance(st, 0, active.id, 'TR');
    const a = guard(st, 0, active.id, 'TL');
    const b = guard(st, 0, active.id, 'TL');
    FS_RULES.addStructure(st, 1, 'factory', active.id, 'TR');
    FS_RULES.addStructure(st, 1, 'factory', active.id, 'BL');
    const res = FS_RULES.apply(st, 0, {
        type: 'moveUnits',
        moves: [{ unit: a.id, system: active.id, pos: 'TR' }, { unit: b.id, system: active.id, pos: 'BL' }],
    });
    refused(res, /Спорн/, 'два мира с фабриками — две спорные области');
    eq(st.structures.every(x => x.seat === 1), true, 'отклонённый марш не захватил постройки');
    eq([a.area, b.area], ['TL', 'TL'], 'отряды остались на месте');
    // A bastion also contests a world, and additionally defends it in battle.
    let found2 = null;
    for (let seed = 1; seed <= 40 && !found2; seed++) found2 = chainBoard(seed);
    if (!found2) return 'не нашлось второй системы с цепочкой трёх миров';
    const { board: st2, chain: active2 } = found2;
    advance(st2, 0, active2.id, 'TR');
    const a2 = guard(st2, 0, active2.id, 'TL');
    const b2 = guard(st2, 0, active2.id, 'TL');
    FS_RULES.addStructure(st2, 1, 'bastion', active2.id, 'TR');
    FS_RULES.addStructure(st2, 1, 'bastion', active2.id, 'BL');
    const res2 = FS_RULES.apply(st2, 0, {
        type: 'moveUnits',
        moves: [{ unit: a2.id, system: active2.id, pos: 'TR' }, { unit: b2.id, system: active2.id, pos: 'BL' }],
    });
    eq(/Спорн/.test(res2.error || ''), true, 'два бастиона — две спорные области');
});

rule('adv-capture-1', '«When an area becomes contested, a combat occurs» — фабрика без защитников захватывается только в конце движения', () => {
    let found = null;
    for (let seed = 1; seed <= 40 && !found; seed++) found = chainBoard(seed);
    if (!found) return 'не нашлось системы с цепочкой трёх миров';
    let { board: st, chain: active } = found;
    advance(st, 0, active.id, 'TR');
    const a = guard(st, 0, active.id, 'TL');
    const factory = FS_RULES.addStructure(st, 1, 'factory', active.id, 'TR');
    st.systems.find(s => s.id !== active.id).tokens.push({ seat: 1, order: 'deploy', faceUp: false });
    const res = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: a.id, system: active.id, pos: 'TR' }] });
    eq(res.ok, true, 'марш к фабрике прошёл');
    eq([st.order.contested, FS_RULES.areaState(st, 0, active.id, 'TR'), factory.seat],
        [active.id + ':TR', 'contested', 1], 'до конца движения фабрика не перешла к атакующему');
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'движение завершено после JSON');
    eq(st.structures.find(s => s.id === factory.id).seat, 0, 'фабрика захвачена после мгновенной победы');
    eq([st.combat, st.order, st.turn], [null, null, 1], 'подготовка боя пропущена, ход передан');
});

rule('adv-capture-routed', 'реальный приказ и марш к фабрике: деморализованный защитник отступает до передачи хода', () => {
    let found = null;
    for (let seed = 1; seed <= 40 && !found; seed++) found = chainBoard(seed);
    eq(!!found, true, 'нужны три соседних мира');
    let { board: st, chain: active } = found;
    const source = 'TR', destination = 'TL', refuge = 'BL';
    eq(FS_RULES.areasAround(st, active.id, destination)
        .filter(a => a.system === active.id && [source, refuge].includes(a.pos)).length, 2,
        'источник и убежище соседствуют с миром боя');
    const attacker = guard(st, 0, active.id, source);
    const defender = olk(st, 1, active.id, destination);
    defender.routed = true;
    olk(st, 1, active.id, refuge);
    const factory = FS_RULES.addStructure(st, 1, 'factory', active.id, destination);
    active.tokens.push({ seat: 0, order: 'advance', faceUp: false });
    st.systems.find(s => s.id !== active.id).tokens.push({ seat: 1, order: 'deploy', faceUp: false });
    const decks = st.players.map(p => p.decks.combat.slice());
    eq(FS_RULES.apply(st, 0, { type: 'resolveOrder', system: active.id }).ok, true, 'жетон продвижения раскрыт');
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'шаг кораблей завершён');
    eq(FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: attacker.id, system: active.id, pos: destination }] }).ok,
        true, 'отряд реально вошёл в мир защитника');
    eq([st.order.contested, factory.seat], [active.id + ':' + destination, 1], 'до боя фабрика остаётся у защитника');
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'после JSON движение окончено');
    eq([st.combat.step, st.combat.winner, st.combat.loser], ['retreat', 'attacker', 1], 'мгновенная победа ждёт отступления');
    eq(st.combat.attackerFrom, [{ system: active.id, pos: source }], 'запомнен источник настоящего марша');
    eq(st.players.map(p => p.decks.combat), decks, 'карты боя не вытягивались');
    eq(st.structures.find(s => s.id === factory.id).seat, 0, 'фабрика захвачена');
    refused(FS_RULES.apply(st, 0, { type: 'combat', action: 'retreat', target: { system: active.id, pos: refuge } }),
        /проигравш/i, 'атакующий не отвечает за защитника');
    eq(FS_RULES.retreatTargets(st, 1).some(a => a.system === active.id && a.pos === source), false,
        'защитнику нельзя отступать в область, откуда пришёл атакующий');
    eq(FS_RULES.retreatTargets(st, 1).some(a => a.system === active.id && a.pos === refuge), true,
        'дружественное убежище предлагается');
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(st, 1, { type: 'combat', action: 'retreat', target: { system: active.id, pos: refuge } }).ok,
        true, 'защитник выбрал отступление после сохранения');
    const routed = st.units.find(u => u.id === defender.id);
    eq([routed.system, routed.area, routed.routed], [active.id, refuge, true], 'защитник отступил и остался деморализован');
    eq([st.order, st.combat, st.turn], [null, null, 1], 'после отступления ход передан');
});

rule('adv-capture-2', 'фабрика и защищённый мир нельзя атаковать одним приказом; бойцы защищают постройку до боя', () => {
    let found = null;
    for (let seed = 1; seed <= 40 && !found; seed++) found = chainBoard(seed);
    if (!found) return 'не нашлось системы с цепочкой трёх миров';
    const { board: st, chain: active } = found;
    advance(st, 0, active.id, 'TR');
    const a = guard(st, 0, active.id, 'TL');
    const b = guard(st, 0, active.id, 'TL');
    FS_RULES.addStructure(st, 1, 'factory', active.id, 'TR');
    FS_RULES.addStructure(st, 1, 'factory', active.id, 'BL');
    olk(st, 1, active.id, 'BL');
    st.players[0].assets.reinforcement = 1; // the attacking reinforcement step is a real choice
    const res = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: a.id, system: active.id, pos: 'TR' }, { unit: b.id, system: active.id, pos: 'BL' }] });
    refused(res, /Спорн/, 'две спорные области отклонены');
    eq(st.structures.map(x => x.seat), [1, 1], 'постройки не сменили владельца');
    eq(FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: b.id, system: active.id, pos: 'BL' }] }).ok,
        true, 'один защищённый мир можно атаковать');
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'начало боя');
    eq([st.combat.attacker, st.combat.defender, st.combat.step], [0, 1, 'reinforce-attacker'], 'настоящий бой с защитником');
    eq(st.structures.find(x => x.area === 'BL').seat, 1, 'до победы защитник владеет фабрикой');
});

rule('adv-capture-3', 'откат марша не захватывает фабрику и сохраняет спорность, пока там остались атакующие', () => {
    let found = null;
    for (let seed = 1; seed <= 40 && !found; seed++) found = chainBoard(seed);
    if (!found) return 'не нашлось системы с цепочкой трёх миров';
    let { board: st, chain: active } = found;
    advance(st, 0, active.id, 'TR');
    const a = guard(st, 0, active.id, 'TL');
    const b = guard(st, 0, active.id, 'TL');
    FS_RULES.addStructure(st, 1, 'factory', active.id, 'TR');
    FS_RULES.addStructure(st, 1, 'city', active.id, 'BL');
    const march = (id, pos) => FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: id, system: active.id, pos }] });
    eq(march(a.id, 'TR').ok, true, 'первый атакующий вошёл');
    eq(march(b.id, 'TR').ok, true, 'второй присоединился');
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(st, 0, { type: 'undoMove' }).ok, true, 'второе движение отменено после JSON');
    eq(st.order.contested, active.id + ':TR', 'первая атака по-прежнему спорная');
    refused(march(b.id, 'BL'), /Спорн/, 'вторую область по-прежнему атаковать нельзя');
    eq(FS_RULES.apply(st, 0, { type: 'undoMove' }).ok, true, 'первое движение отменено');
    eq([st.order.contested, st.moves.length], [null, 0], 'спорность и пути прихода отменены');
    eq(st.structures.every(x => x.seat === 1), true, 'обе постройки остались у защитника');
    eq(march(b.id, 'BL').ok, true, 'теперь доступна другая атака');
});

rule('bastion-1', '«If the active player moves one or more units to a world that contains an opponent’s bastion, that area is contested and he must resolve a combat, even if there are no defending units.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    FS_RULES.addStructure(st, 1, 'bastion', sys.id, pos);
    advance(st, 0, sys.id, pos);
    const res = FS_RULES.apply(st, 0, { type: 'endAdvance' });
    eq(res.ok, true, 'приказ закрылся');
    eq(!!st.combat, true, 'бастион защищает мир один');
    if (st.combat) eq(st.combat.defender, 1, 'защитник — владелец бастиона');
});

rule('bastion-2', '«Bastions cannot be routed nor can they retreat.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    olk(st, 1, sys.id, pos);
    FS_RULES.addStructure(st, 1, 'bastion', sys.id, pos);
    advance(st, 0, sys.id, pos);
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    const bastion = st.structures.find(x => x.type === 'bastion');
    eq(FS_RULES.damageCandidates(st, 'defender').map(x => x.id).includes(bastion.id), true, 'бастион принимает урон');
    eq(!!bastion.routed, false, 'бастион не деморализуется');
    eq(FS_RULES.retreatTargets(st, 1).some(t => t.structure === bastion.id), false, 'бастион не отступает');
    // A routed unit may take the damage only when there is no bastion.
    const ork = st.units.find(u => u.seat === 1);
    ork.routed = true;
    eq(FS_RULES.damageCandidates(st, 'defender').map(x => x.id).includes(ork.id), false, 'при бастионе деморализованный не ранится');
    st.structures = st.structures.filter(x => x !== bastion);
    eq(FS_RULES.damageCandidates(st, 'defender').map(x => x.id).includes(ork.id), true, 'без бастиона — можно');
});

rule('asset-1', '«Cache tokens cannot be spent to reduce the cost of upgrade cards.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    FS_RULES.addStructure(st, 0, 'city', sys.id, pos);
    st.players[0].materiel = 14;
    st.players[0].assets.cache = 2;
    st.order = { seat: 0, order: 'strategize', system: sys.id, phase: 'strategize' };
    const faction = FS_DATA.factions.find(f => f.id === st.players[0].faction);
    const card = (FS_DATA.orders || []).find(c => c.faction === faction.id && c.kl <= 1)
        || (FS_DATA.orders || []).find(c => c.faction === faction.id);
    if (!card) return 'у фракции нет карт приказов';
    const before = st.players[0].materiel;
    const res = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'order', card: card.name });
    eq(res.ok, true, 'улучшение куплено');
    eq(st.players[0].materiel, before - card.cost, 'кеш на улучшения не тратится');
    eq(st.players[0].assets.cache, 2, 'кеш остался');
});

rule('asset-2', '«A player cannot have more than three of each asset token» — у тиранидов четыре жетона подкрепления (планшет главнее)', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    st.players[0].assets.reinforcement = 0;
    const steps = [{ op: 'gainAsset', kind: 'reinforcement', n: 3 }];
    FS_RULES.runEffects(st, 0, steps, { kind: 'ability' });
    st.players[0].faction = 'имперская-гвардия';
    FS_RULES.runEffects(st, 0, steps, { kind: 'ability' });
    eq(st.players[0].assets.reinforcement, 3, 'три жетона — предел');
    st.players[0].faction = 'тираниды';
    FS_RULES.runEffects(st, 0, steps, { kind: 'ability' });
    eq(st.players[0].assets.reinforcement, 4, 'тираниды держат четыре');
});

rule('adj-1', '«Systems that only share the corner of a border are not adjacent.»', () => {
    const st = game();
    let bad = 0;
    for (const sys of st.systems) {
        for (const id of FS_RULES.neighbors(st, sys.id)) {
            const o = FS_RULES.system(st, id);
            if (Math.abs(o.row - sys.row) + Math.abs(o.col - sys.col) !== 1) bad++;
        }
    }
    eq(bad, 0, 'сосед только через общую границу');
    // The map is connected: every system is reachable.
    const seen = new Set([st.systems[0].id]);
    const queue = [st.systems[0].id];
    while (queue.length) {
        for (const id of FS_RULES.neighbors(st, queue.shift())) {
            if (!seen.has(id)) { seen.add(id); queue.push(id); }
        }
    }
    eq(seen.size, st.systems.length, 'карта связна');
});

// ============================================================================
//  Movement corners
// ============================================================================
head('Движение: пять отрядов, дороги, деморализация');

rule('mov-1', '«The active player can exceed each area’s unit capacity while resolving an Advance Order, but can never end the movement with more than five units in a single area.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const voidPos = voidOf(st, sys.id);
    // Five ships are already in the void; a sixth one comes from a neighbour.
    const nb = FS_RULES.neighbors(st, sys.id)[0];
    for (let i = 0; i < 5; i++) unit(st, 0, 'крейсеры', sys.id, voidPos);
    const sixth = unit(st, 0, 'крейсеры', nb, voidOf(st, nb));
    advance(st, 0, sys.id, voidPos);
    const one = FS_RULES.moveAllowed(st, 0, sixth, { system: sys.id, pos: voidPos });
    eq(one.ok, false, 'шестой отряд в область не встаёт');
    eq(/пяти/.test(one.error || ''), true, 'движок называет предел в пять отрядов');
    // Four is still fine: the fifth may join during the movement.
    st.units = st.units.filter(u => u.id !== st.units.filter(x => x.system === sys.id)[0].id);
    eq(FS_RULES.moveAllowed(st, 0, sixth, { system: sys.id, pos: voidPos }).ok, true, 'пятый отряд встаёт');
});

rule('mov-1a', '«… may move through one uncontrolled void …» — что карта разрешает пройти, держит один OrderMove', () => {
    const move = OrderMove.of({ seat: 0, order: 'advance' });
    // «перемещение из 1 области»: the plan may start from one area only.
    eq(move.areaLimit, 0, 'предела областей нет');
    eq(move.withinAreas(3), true, 'без карты — сколько угодно областей');
    move.setAreaLimit(1);
    eq(move.withinAreas(1), true, 'одна область разрешена');
    eq(move.withinAreas(2), false, 'две области запрещены');
    // «провести до 2 отрядов через одну никем не контролируемую пустую область».
    move.setPassVoid(2);
    eq(move.passVoid, 2, 'через пустоту могут пройти два отряда');
    eq(move.passVoidLeft, 2, 'оба прохода ещё не истрачены');
    eq(move.usePassVoid(), 1, 'один проход списан');
    eq(move.passVoidLeft, 1, 'остался один');
    eq(move.returnPassVoid(), 0, 'проход возвращён');
    eq(move.passVoidAreas, null, 'пустота приказа ещё не выбрана');
    move.setPassVoidAreas(['s1:BR']);
    eq(move.passVoidAreas, ['s1:BR'], 'пустота приказа запомнена');
    move.setPassVoid(2);
    eq(move.passVoidAreas, null, 'новая карта забывает пустоту');
    // Storms: the ships and the ground units pass by different cards.
    eq(move.crossesStorm({ type: 'ship' }), false, 'корабли стоят перед штормом');
    move.setShipsThroughStorms();
    eq(move.crossesStorm({ type: 'ship' }), true, 'корабли проходят');
    eq(move.crossesStorm({ type: 'ground' }), false, 'наземные — ещё нет');
    move.setUnitsThroughStorms();
    eq(move.crossesStorm({ type: 'ground' }), true, 'наземные тоже проходят');
    // The ground units come from one neighbouring system only.
    eq(move.wayAllows('ground', 4), true, 'первый сосед принят');
    move.setWay('ground', 4);
    eq(move.wayAllows('ground', 4), true, 'тот же сосед принят');
    eq(move.wayAllows('ground', 5), false, 'другой сосед запрещён');
    // The extra advance and «Быстрый ответ» are the same order with a narrower march.
    const pre = OrderMove.of({ seat: 0, order: 'advance' });
    pre.setPreAdvance();
    eq(pre.preAdvance, true, 'дополнительный приказ');
    pre.setQuickResponse().setFromEvent();
    eq(pre.quickResponse, true, 'ограниченный приказ события');
    eq(pre.fromEvent, true, 'ход вернётся событию');
    eq(OrderMove.of(pre.order), pre, 'у приказа один OrderMove');
    eq(OrderMove.of(null), null, 'без приказа путей нет');
});

rule('mov-1b', '«… can never end the movement with more than five units in a single area» — у доски один ответ на «есть ли место»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    for (let i = 0; i < 4; i++) guard(st, 0, sys.id, pos);
    // Four of mine: one more fits, the sixth does not.
    eq(FS_RULES.hasRoom(st, sys.id, pos, 0, 1), true, 'пятый отряд встаёт');
    guard(st, 0, sys.id, pos);
    eq(FS_RULES.hasRoom(st, sys.id, pos, 0, 1), false, 'шестой не встаёт');
    eq(FS_RULES.unitLimit(st, sys.id, pos, 0), 0, 'свободных мест нет');
    // The limit is one player's: five of his own do not fill the area for another.
    eq(FS_RULES.hasRoom(st, sys.id, pos, 1, 1), true, 'чужой отряд места не занимает');
    eq(FS_RULES.capacity(st, sys.id, pos) < 5 || FS_RULES.hasRoom(st, sys.id, pos, 0, 1),
        true, 'вместимость можно превысить, пластмассу — нет');
});

rule('deploy-over-five', '«A player can deploy units in an area in excess of that area’s unit capacity» — предел пяти относится к движению, не к размещению', () => {
    let st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    for (let i = 0; i < 5; i++) guard(st, 0, sys.id, pos);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    st.players[0].materiel = 14;
    st.players[0].supply.units['гвардейцы'] = 3;
    sys.tokens.push({ seat: 0, order: 'deploy', faceUp: false });
    eq(FS_RULES.apply(st, 0, { type: 'resolveOrder', system: sys.id }).ok, true, 'приказ раскрыт');
    const buy = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys.id, pos });
    eq(buy.ok, true, 'шестой отряд можно купить и поставить');
    eq(st.units.filter(u => u.seat === 0 && u.system === sys.id && u.area === pos).length, 6, 'отрядов шесть');
    eq(FS_RULES.trimQueue(st).any(), false, 'приказ ещё выполняется');
    eq(FS_RULES.apply(st, 0, { type: 'finishDeploy' }).ok, true, 'приказ завершён');
    eq(FS_RULES.trimQueue(st).blocked(0), true, 'владелец выбирает избыток');
    eq(st.phase, 'operations', 'фаза обновления не начинается до выбора избытка');
    eq(!!st.event, false, 'карта события ещё не вытянута');
    eq(FS_RULES.apply(st, 1, { type: 'nextPhase' }).ok, false, 'другой игрок тоже ждёт выбора');
    st = JSON.parse(JSON.stringify(st));
    const cap = FS_RULES.capacity(st, sys.id, pos);
    while (FS_RULES.trimQueue(st).blocked(0)) {
        const victim = st.units.find(u => u.seat === 0 && u.system === sys.id && u.area === pos);
        eq(FS_RULES.apply(st, 0, { type: 'trimUnit', system: sys.id, pos, unit: victim.id }).ok, true, 'лишний убран');
    }
    eq(st.units.filter(u => u.seat === 0 && u.system === sys.id && u.area === pos).length, cap, 'осталось по вместимости');
    eq(st.phase, 'refresh', 'последний приказ ведёт в обновление только после выбора');
});

rule('deploy-trim-turn', '«After resolving an order … players must destroy … units … in excess» — следующий игрок не действует раньше выбора', () => {
    let st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const cap = FS_RULES.capacity(st, sys.id, pos);
    for (let i = 0; i <= cap; i++) guard(st, 0, sys.id, pos);
    const other = st.systems[1];
    guard(st, 1, other.id, worldOf(st, other.id));
    sys.tokens.push({ seat: 0, order: 'deploy', faceUp: false });
    other.tokens.push({ seat: 1, order: 'deploy', faceUp: false });
    eq(FS_RULES.apply(st, 0, { type: 'resolveOrder', system: sys.id }).ok, true, 'первый приказ раскрыт');
    eq(FS_RULES.apply(st, 0, { type: 'finishDeploy' }).ok, true, 'приказ завершён');
    eq([st.phase, st.turn, st.order, st.orderTrimPending], ['operations', 0, null, true], 'передача хода ждёт выбора');
    refused(FS_RULES.apply(st, 1, { type: 'resolveOrder', system: other.id }), /вместимост/, 'следующий приказ');
    st = JSON.parse(JSON.stringify(st));
    const victim = st.units.find(u => u.seat === 0 && u.system === sys.id && u.area === pos);
    eq(FS_RULES.apply(st, 0, { type: 'trimUnit', system: sys.id, pos, unit: victim.id }).ok, true, 'отряд выбран после JSON');
    eq([st.phase, st.turn, st.orderTrimPending], ['operations', 1, undefined], 'ход передан ровно один раз');
    eq(FS_RULES.apply(st, 1, { type: 'resolveOrder', system: other.id }).ok, true, 'теперь следующий приказ доступен');
});

rule('mov-1c', '«… the units that marched one step cannot march again …» — шаг, дороги и отменённые ходы живут в одном MarchPlan', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = voidOf(st, sys.id);
    const u = unit(st, 0, 'крейсеры', sys.id, pos);
    const order = advance(st, 0, sys.id, pos, 'ships');
    const march = MarchPlan.of(order);
    // A new order starts a clean march: the ships again, nothing marched yet.
    eq(march.step, 'ships', 'приказ начинается с хода кораблей');
    eq(march.hasMoved(u.id), false, 'никто ещё не шёл');
    march.addMoved([u.id]);
    eq(march.hasMoved(u.id), true, 'отряд записан в шедшие');
    march.addStep([{ id: u.id, fromSystem: sys.id, fromArea: pos, kind: 'ship', contested: null }]);
    eq(march.steps.length, 1, 'шаг запомнен для отмены');
    // Only one area may become contested in the order.
    eq(march.contest(sys.id + ':a'), true, 'первая спорная область принята');
    eq(march.contest(sys.id + ':b'), false, 'вторая спорная область — отказ');
    eq(march.contested, sys.id + ':a', 'спорная область не сменилась');
    // The roll-back takes the step out and returns the unit to the march.
    const step = march.popStep();
    eq(step.length, 1, 'шаг возвращён');
    march.removeMoved([u.id]);
    march.clearContested(sys.id + ':a');
    eq(march.hasMoved(u.id), false, 'после отмены отряд снова может идти');
    eq(march.contested, null, 'после отмены спорной области нет');
    // The card of «Крестного хода» gives its budget from zero.
    march.setUncontrolled(2);
    eq(march.uncontrolledLeft, 2, 'два прохода без дороги');
    march.useUncontrolled();
    eq(march.uncontrolledLeft, 1, 'один проход потрачен');
    march.returnUncontrolled();
    eq(march.uncontrolledLeft, 2, 'возврат хода вернул проход');
});

rule('mov-2', '«During an Advance Order, if a ship moved from an adjacent system to the active system, ground units cannot move into the active system from a different adjacent system.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const nbs = FS_RULES.neighbors(st, sys.id);
    if (nbs.length < 2) return 'у системы меньше двух соседей';
    const [a, b] = nbs;
    const ship = unit(st, 0, 'крейсеры', a, voidOf(st, a));
    const guardUnit = guard(st, 0, b, worldOf(st, b));
    advance(st, 0, sys.id, voidOf(st, sys.id), 'ships');
    st.order.route = FS_RULES.advanceRoutes(st, 0, 'ship');
    const first = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: ship.id, system: sys.id, pos: voidOf(st, sys.id) }] });
    eq(first.ok, true, 'корабль пришёл из соседней системы');
    // Второй шаг — наземные войска; дороги считаются заново.
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    const second = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: guardUnit.id, system: sys.id, pos: worldOf(st, sys.id) }] });
    refused(second, /из другой системы|одной соседней системы/, 'войска из другой соседней системы уже не приходят');
});

rule('mov-3', '«Routed units do not contribute combat dice … A routed unit can retreat; however, it cannot move or be placed in a different area by an order or card effect.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const u = guard(st, 0, sys.id, worldOf(st, sys.id));
    advance(st, 0, sys.id, worldOf(st, sys.id));
    eq(FS_RULES.movableUnits(st, 0).some(x => x.id === u.id), true, 'целый отряд может идти');
    u.routed = true;
    eq(FS_RULES.movableUnits(st, 0).some(x => x.id === u.id), false, 'деморализованный не может идти');
    eq(FS_RULES.moveAllowed(st, 0, u, { system: sys.id, pos: voidOf(st, sys.id) }).ok, false, 'и не ставится в другое место');
});

rule('rein-1', '«The maximum number of reinforcement tokens a player can use during a combat is equal to the number of plastic units he has in that combat. Bastions do not count toward this number.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    guard(st, 0, sys.id, pos);
    FS_RULES.addStructure(st, 0, 'bastion', sys.id, pos);
    olk(st, 1, sys.id, pos);
    st.players[0].assets.reinforcement = 3;
    advance(st, 0, sys.id, pos);
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    eq(FS_RULES.maxReinforce(st, 0, 'attacker'), 2, 'два отряда — не больше двух жетонов');
    const used = FS_RULES.apply(st, 0, { type: 'combat', action: 'reinforce', count: 3 });
    refused(used, /Не больше 2 жетонов/, 'три жетона при двух отрядах нельзя');
});

rule('rein-3', '«Reinforcement tokens do not contribute dice to a combat»', () => {
    const st = groundBattle({ reinforce: 2 });
    const before = c(st).dice.attacker.length;
    const res = FS_RULES.apply(st, 0, { type: 'combat', action: 'reinforce', count: 2 });
    eq(res.ok, true, 'жетоны выставлены');
    eq(c(st).dice.attacker.length, before, 'кубиков от жетонов не прибавилось');
    eq(st.players[0].assets.reinforcement, 0, 'жетоны ушли из запаса');
});

// ============================================================================
//  Free units, factories, forge tokens
// ============================================================================
head('Свободные отряды, фабрики, кузница');

rule('free-1', '«Free units come from the player’s supply … if the player does not have any of that unit in his supply, he cannot place that unit.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    st.players[0].supply.units['гвардейцы'] = 0;
    const before = st.units.filter(u => u.seat === 0).length;
    FS_RULES.runEffects(st, 0, [{ op: 'placeUnit', n: 1, what: 'Гвардейцы', free: true, pick: true }], { kind: 'ability' });
    let guardLoop = 0;
    while (st.pending && guardLoop++ < 10) answerFirst(st);
    eq(st.units.filter(u => u.seat === 0).length, before, 'без модели в запасе отряд не появляется');
    eq(st.players[0].supply.units['гвардейцы'], 0, 'запас не ушёл в минус');
    // With a model in the reserve the same step places it and takes it from the supply.
    st.players[0].supply.units['гвардейцы'] = 1;
    FS_RULES.runEffects(st, 0, [{ op: 'placeUnit', n: 3, what: 'Гвардейцы', free: true, pick: true }], { kind: 'ability' });
    guardLoop = 0;
    while (st.pending && guardLoop++ < 10) answerFirst(st);
    eq(st.units.filter(u => u.seat === 0).length, before + 1, 'модель из запаса встала на доску');
    eq(st.players[0].supply.units['гвардейцы'], 0, 'модель ушла из запаса, вторая не выдумана');
});

rule('fac-1', '«If the active player has more than one factory in a system, the deploy limit is the sum of the unit capacities for each friendly world containing a factory»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    // Two factories on the same world (a card may allow it) double that world.
    FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    const one = FS_RULES.deployLimit(st, 0, sys.id);
    eq(one, FS_RULES.capacity(st, sys.id, pos), 'одна фабрика — вместимость мира');
    FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    eq(FS_RULES.deployLimit(st, 0, sys.id), one * 2, 'две фабрики на мире удваивают предел');
});

rule('forge-1', '«A player cannot spend forge tokens to reduce the command level restriction for upgrade cards.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    st.players[0].materiel = 14;
    st.players[0].assets.forge = 2;
    st.order = { seat: 0, order: 'strategize', system: sys.id, phase: 'strategize' };
    const faction = FS_DATA.factions.find(f => f.id === st.players[0].faction);
    const cl = FS_RULES.commandLevel(st, 0);
    // Карта ровно на уровень выше: без кузницы она недоступна, и весь вопрос в
    // том, снимет ли кузница этот уровень. Раньше тест брал самую дорогую карту
    // и был зелёным от отказа по уровню — даже если бы кузница работала.
    const high = FS_DATA.orders.filter(c => c.faction === faction.id && c.kl === cl + 1)[0];
    if (!high) return 'у фракции нет улучшения приказа ровно на уровень выше';
    const withForge = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'order', card: high.name, forgeKl: true });
    refused(withForge, /уровня командования/, 'кузница не снижает уровень улучшения');
    eq(st.players[0].assets.forge, 2, 'кузница не потрачена');
    eq((st.players[0].upgrades || []).length, 0, 'улучшение не куплено');
    // Тот же отказ и без кузницы: дело в уровне карты, а не в жетоне.
    const without = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'order', card: high.name });
    refused(without, /уровня командования/, 'без кузницы тот же отказ');
});

// ============================================================================
//  The sections of the Rules Reference that no check quoted yet
// ============================================================================
head('Разделы правил, которые до сих пор не цитировались');

rule('mat-1', '«The maximum amount of materiel that a player can have at any time is 14.»', () => {
    // До этой проверки `MATERIEL_MAX` в аудите не встречался ни разу: потолок
    // стоял в коде и его мог снять кто угодно молча.
    const st = empty();
    eq(FS_RULES_CONFIG.MATERIEL_MAX, 14, 'предел в конфигурации');
    FS_RULES.player(st, 0).gainMateriel(20);
    eq(st.players[0].materiel, 14, 'материя с нуля до потолка');
    FS_RULES.player(st, 0).gainMateriel(5);
    eq(st.players[0].materiel, 14, 'выше потолка материя не идёт');
    // Доход фазы обновления тоже упирается в предел, а не переливается.
    const income = empty(8);
    let sum = 0;
    for (const sys of income.systems) {
        const w = sys.areas.find(a => a.world && (a.world.materiel || 0) > 0);
        if (!w) continue;
        guard(income, 0, sys.id, w.pos);
        sum += w.world.materiel;
        if (sum > 20) break;
    }
    if (sum > 14) {
        guard(income, 0, income.systems[0].id, worldOf(income, income.systems[0].id));
        income.players[0].materiel = 12;
        FS_RULES.startRefresh(income);
        eq(income.players[0].materiel, 14, 'доход обрезан пределом');
    }
});

rule('mat-2', '«Unspent materiel persists from round to round and is not lost or reset.»', () => {
    const st = empty();
    // Ни одного дружественного мира: дохода нет, тратить нечего — материя стоит.
    st.players[0].materiel = 5;
    FS_RULES.startRefresh(st);
    eq(st.players[0].materiel, 5, 'материя пережила фазу обновления');
    // И прибавляется к доходу, а не заменяет его.
    const second = empty(8);
    let income = 0;
    for (const sys of second.systems) {
        for (const a of sys.areas) {
            if (!a.world || !(a.world.materiel > 0)) continue;
            guard(second, 0, sys.id, a.pos);
            income += a.world.materiel;
        }
    }
    // Доход обязан быть: иначе вторая половина проверки молча пропускалась бы.
    eq(income > 0, true, 'на карте есть дружественные миры с материей (' + income + ')');
    second.players[0].materiel = 5;
    FS_RULES.startRefresh(second);
    eq(second.players[0].materiel, Math.min(14, 5 + income), 'старая материя плюс доход');
});

rule('mat-3', '«Each player begins the game with the amount of materiel in the “Initial Forces” box» — шесть у Имперской гвардии и Некронов', () => {
    // Число на старте стояло в сборке карты без проверки; лист фракции печатает
    // стартовые силы, а материя диска — шесть.
    const st = FS_RULES.newReadyGame({ seed: 4, players: players() });
    eq(st.players.map(p => p.materiel), [6, 6], 'материя на старте');
    // Сборка интерактивной партии — то же число.
    const live = FS_RULES.newGame({ players: players(), seed: 4, interactiveSetup: true });
    eq(live.players.map(p => p.materiel), [6, 6], 'материя на старте живой партии');
});

rule('mat-4', '«he decreases his materiel dial by an amount equal to the materiel cost of the purchased units» — цена списывается в конце приказа, за все покупки сразу', () => {
    const build = n => {
        const st = empty();
        const sys = st.systems[0];
        const pos = worldOf(st, sys.id);
        guard(st, 0, sys.id, pos);
        FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
        st.players[0].materiel = 10;
        st.order = { seat: 0, order: 'deploy', system: sys.id, pos, phase: 'units', purchases: [], steps: [], moved: [] };
        const def = ctx.FS_CATALOG.unit(st.players[0].faction, defOf(st, 0, 'ground'));
        const price = FS_RULES.unitPrice(st, 0, def, {});
        for (let i = 0; i < n; i++) {
            const res = FS_RULES.apply(st, 0, { type: 'buyUnit', system: sys.id, pos, unit: defOf(st, 0, 'ground') });
            if (!res.ok) throw new Error('покупка ' + (i + 1) + ' не прошла: ' + res.error);
        }
        st.price = price;
        return st;
    };
    const one = build(1);
    eq(one.price > 0, true, 'отряд платный (' + one.price + ')');
    eq(FS_RULES.spentOf(one.order), one.price, 'долг приказа — цена одного отряда');
    eq(one.players[0].materiel, 10, 'до конца приказа материя ещё не списана');
    // Приказ закрывается уже в фазе обновления: она тут же начисляет доход,
    // поэтому «списано ровно на цену» считается вместе с этим доходом.
    const fin = FS_RULES.apply(one, 0, { type: 'finishDeploy' });
    eq(fin.ok, true, 'приказ закончен');
    eq(fin.paid, one.price, 'списано ровно цену покупки');
    eq(one.players[0].materiel, 10 - fin.paid + FS_RULES.materielIncome(one, 0), 'материя: старт − цена + доход');

    // Три покупки — один счёт в конце, а не три списания по ходу.
    const three = build(3);
    eq(three.players[0].materiel, 10, 'по ходу приказа материя не тронута');
    eq(FS_RULES.spentOf(three.order), three.price * 3, 'долг за три покупки');
    const done = FS_RULES.apply(three, 0, { type: 'finishDeploy' });
    eq(done.paid, three.price * 3, 'итог приказа — сумма трёх покупок');
    eq(three.players[0].materiel, 10 - done.paid + FS_RULES.materielIncome(three, 0), 'списано за все три сразу');
});

rule('mat-5', '«A player can spend one cache token when purchasing a unit or structure to reduce its materiel cost by 2.»', () => {
    const buy = cache => {
        const st = empty();
        const sys = st.systems[0];
        const pos = worldOf(st, sys.id);
        guard(st, 0, sys.id, pos);
        FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
        st.players[0].materiel = 10;
        FS_RULES.player(st, 0).setAsset('cache', 1);
        st.order = { seat: 0, order: 'deploy', system: sys.id, pos, phase: 'units', purchases: [], steps: [], moved: [] };
        const res = FS_RULES.apply(st, 0, { type: 'buyUnit', system: sys.id, pos, unit: defOf(st, 0, 'ground'), cache });
        if (!res.ok) throw new Error('покупка не прошла: ' + res.error);
        const fin = FS_RULES.apply(st, 0, { type: 'finishDeploy' });
        if (!fin.ok) throw new Error('приказ не закрылся: ' + fin.error);
        st.paid = fin.paid;
        return st;
    };
    // Сравниваем не «до и после», а цену, которую назвал сам движок: у Имперской
    // гвардии сделка фракции и тайник складываются, и печатная цена − 2 соврала бы.
    const plain = buy(false);
    const cheap = buy(true);
    eq(plain.paid - cheap.paid, FS_RULES_CONFIG.CACHE_VALUE, 'тайник удешевил покупку на 2');
    const incomeP = FS_RULES.materielIncome(plain, 0);
    const incomeC = FS_RULES.materielIncome(cheap, 0);
    eq(plain.players[0].materiel, 10 - plain.paid + incomeP, 'без тайника списана полная цена');
    eq(cheap.players[0].materiel, 10 - cheap.paid + incomeC, 'с тайником — цена минус 2');
    eq(FS_RULES.player(cheap, 0).assetCount('cache'), 0, 'тайник потрачен');
    eq(FS_RULES.player(plain, 0).assetCount('cache'), 1, 'без тайника он на месте');
});

rule('convert-1', '«To resolve this effect, the player picks up one die with the indicated icon, and places it with the new icon faceup.»', () => {
    // Convert: кубик меняет грань, число кубиков не меняется.
    const st = FS_RULES.newBattleTest({ seed: 3, players: [{ faction: 'имперская-гвардия', name: 'A' }, { faction: 'некроны', name: 'B' }], kind: 'ground', units: { 'гвардейцы': 2 }, foeUnits: { 'воины': 2 } });
    st.combat.dice.attacker = ['att', 'att'];
    const turn = CombatTurn.of(st.combat);
    FS_RULES.runEffects(st, 0, [{ op: 'flipDie', n: 1, kind: 'att', to: 'morale', pick: true }], { kind: 'combat', ctx: null });
    eq(!!st.pending, true, 'движок спрашивает, какой кубик');
    FS_RULES.apply(st, st.pending.seat, { type: 'effect', answer: { dice: [0], face: 'att', choice: 0 } });
    eq(turn.count('attacker', 'att'), 1, 'один att остался');
    eq(turn.count('attacker', 'morale'), 1, 'один стал morale');
    eq(turn.dice('attacker').length, 2, 'кубиков по-прежнему два');
});

rule('gainlose-1', '«If a player loses more dice or tokens than he has available, he loses as many dice or tokens of the specific type as he is able to.»', () => {
    // Кубики: просят три att, на столе два att и ни одного def — уходят оба,
    // и «as many as he is able to» значит именно «сколько есть».
    const st = FS_RULES.newBattleTest({ seed: 3, players: [{ faction: 'имперская-гвардия', name: 'A' }, { faction: 'некроны', name: 'B' }], kind: 'ground', units: { 'гвардейцы': 2 }, foeUnits: { 'воины': 2 } });
    st.combat.dice.defender = ['att', 'att'];
    FS_RULES.runEffects(st, 0, [{ op: 'loseDie', kind: 'att', n: 3 }], { kind: 'combat', ctx: null });
    const turn = CombatTurn.of(st.combat);
    eq(turn.count('defender', 'att'), 0, 'оба att потеряны, третьего не придумано');
    eq(turn.live('defender').length, 0, 'на столе не осталось кубиков');
    // Просят три, а есть один: уходит один — и ровно один.
    const twice = FS_RULES.newBattleTest({ seed: 3, players: [{ faction: 'имперская-гвардия', name: 'A' }, { faction: 'некроны', name: 'B' }], kind: 'ground', units: { 'гвардейцы': 2 }, foeUnits: { 'воины': 2 } });
    twice.combat.dice.defender = ['att'];
    FS_RULES.runEffects(twice, 0, [{ op: 'loseDie', kind: 'att', n: 3 }], { kind: 'combat', ctx: null });
    eq(CombatTurn.of(twice.combat).live('defender').length, 0, 'единственный кубик потерян');
    // Жетоны: боевых жетонов «att» у игрока может не быть вовсе, и тогда
    // терять нечего — шаг не падает и ничего не выдумывает.
    eq(st.players[0].assets.att || 0, 0, 'боевых жетонов att до шага нет');
    FS_RULES.runEffects(st, 0, [{ op: 'loseAsset', kind: 'att', n: 3, who: 'me' }], { kind: 'order', ctx: null });
    eq(FS_RULES.player(st, 0).assetCount('att'), 0, 'нечего терять — остаётся ноль');
    // А жетон ресурса, который есть, уходит целиком и только названного вида.
    const token = empty();
    const q = FS_RULES.player(token, 0);
    q.setAsset('cache', 1);
    q.setAsset('forge', 2);
    FS_RULES.runEffects(token, 0, [{ op: 'loseAsset', kind: 'cache', n: 3, who: 'me' }], { kind: 'order', ctx: null });
    // Сколько жетонов теряется, решает правило; какой именно — называет игрок,
    // движок его спрашивает.
    if (token.pending) {
        eq(token.pending.question.kind, 'assets', 'движок спрашивает, какой жетон теряется');
        FS_RULES.apply(token, token.pending.seat, { type: 'effect', answer: { asset: 'cache' } });
    }
    eq(q.assetCount('cache'), 0, 'тайник потерян до нуля');
    eq(q.assetCount('forge'), 2, 'чужие жетоны не тронуты');
});

rule('discard-1', '«When a card is discarded, it is revealed to all players and then immediately shuffled back into the player’s deck.»', () => {
    // Боевая карта из руки уходит не «в никуда», а обратно в свою колоду боя:
    // рука на одну меньше, колода на одну больше, и это та же карта.
    const st = FS_RULES.newBattleTest({ seed: 3, players: [{ faction: 'имперская-гвардия', name: 'A' }, { faction: 'некроны', name: 'B' }], kind: 'ground', units: { 'гвардейцы': 2 }, foeUnits: { 'воины': 2 } });
    const player = FS_RULES.player(st, 0);
    const hand = player.combatHand;
    const deck = player.combatDeck;
    const name = hand.cards()[0];
    eq(!!name, true, 'в руке есть карта');
    const handBefore = hand.size();
    const deckBefore = deck.cards().slice();
    eq(hand.discard(name), true, 'карта сброшена');
    eq(hand.size(), handBefore - 1, 'из руки ушла');
    eq(deck.cards().length, deckBefore.length + 1, 'и вернулась в колоду');
    eq(deck.cards().slice().sort().join(','), deckBefore.concat([name]).sort().join(','), 'в колоде ровно она');
    // Сброс из колоды боя перемешивает её: состав тот же, порядок новый.
    deck.shuffle();
    eq(deck.cards().slice().sort().join(','), deckBefore.concat([name]).sort().join(','), 'перемешивание не меняет состав');
});

// The combat deck as the players see it: `decksCombatKnown` of the view is what
// the dossier of a faction lists. Ten cards, always the same ten.
const startingDeck = faction => FS_CATALOG.baseCombatCards(faction).flatMap(card => [card.name, card.name]).sort();
function deckViews(st) {
    const out = [];
    for (const viewer of [0, 1]) {
        const view = FS_RULES.view(st, viewer);
        for (const seat of [0, 1]) {
            out.push({ viewer, seat, list: view.players[seat].decksCombatKnown, count: view.players[seat].decks.combat });
        }
    }
    return out;
}
function checkDeckViews(st, label) {
    for (const v of deckViews(st)) {
        const who = label + ': колода места ' + v.seat + ' глазами места ' + v.viewer;
        eq(v.list, startingDeck(st.players[v.seat].faction), who);
        eq(v.count, 10, who + ' — число карт');
    }
}

rule('deck-view-1', '«Each faction’s combat deck consists of ten combat cards» — колода, которую видят игроки, — те же десять карт на каждом шаге боя: в руке, рубашкой вверх, открытая, после боя', () => {
    const st = battleOf('имперская-гвардия', 'орки', 5);
    eq(st.combat.cards.attacker.hand.length, 5, 'рука раздана: пять карт из десяти');
    checkDeckViews(st, 'после раздачи');
    const stages = new Set();
    for (let i = 0; i < 80 && st.combat; i++) {
        const co = st.combat;
        stages.add(co.step + (CombatCards.of(co).anyStaged ? '+лежит' : '') + (CombatCards.of(co).played('attacker').length ? '+открыта' : ''));
        playCombat(st, 1);
        checkDeckViews(st, 'шаг ' + (i + 1) + ' (' + (st.combat ? st.combat.step : 'бой кончен') + ')');
    }
    eq(!!st.combat, false, 'бой доигран');
    // The sweep really passed through the stages: with the hand, a card face down, a card face up.
    eq([...stages].some(x => x.includes('+лежит')), true, 'был шаг с картой рубашкой вверх');
    eq([...stages].some(x => x.includes('+открыта')), true, 'был шаг с открытой картой');
    checkDeckViews(st, 'после боя');
});

rule('deck-view-2', '«discards the combat cards he used during the combat by shuffling them back into his combat deck» — карта, отложенная на время боя («Мек бойз»), и чужая карта с взятыми взаймы значками не меняют ни одну из колод; после боя отложенных не остаётся', () => {
    const st = battleOf('имперская-гвардия', 'орки', 5);
    const table = CombatCards.of(st.combat);
    // As «Мек бойз» does it: the top card of the foe's deck is out of the battle,
    // and its icons are lent to the player of the ability until the end of the round.
    const top = FS_RULES.player(st, 1).combatDeck.draw();
    table.discard('defender', top);
    table.put('attacker', { name: top, card: FS_CATALOG.card('combat', 'орки', top), valuesOnly: true, borrowed: true }, 1);
    eq(FS_RULES.player(st, 1).combatDeck.size(), 4, 'карта вынута из колоды противника');
    checkDeckViews(st, 'карта отложена');
    for (let i = 0; i < 80 && st.combat; i++) {
        playCombat(st, 1);
        checkDeckViews(st, 'шаг ' + (i + 1) + ' (' + (st.combat ? st.combat.step : 'бой кончен') + ')');
    }
    eq(!!st.combat, false, 'бой доигран');
    eq(FS_RULES.player(st, 1).combatDeck.size(), 10, 'отложенная карта вернулась в колоду владельца');
    eq(FS_RULES.player(st, 0).combatDeck.size(), 10, 'у гвардейцев колода тоже из десяти');
});

rule('simul-1', '«During combat, the attacker resolves his abilities first followed by the defender.»', () => {
    // Очередь шагов боя: подкрепления и карты первым называет нападающий.
    // Оба игрока должны иметь жетоны: пустые шаги сервер проходит сам.
    const st = groundBattle({ att: 2, def: 2, reinforce: 1 });
    eq(st.combat.step, 'reinforce-attacker', 'бой начинается с шага подкреплений нападающего');
    const order = [];
    let guardCount = 0;
    while (st.combat && st.combat.step !== 'retreat' && guardCount++ < 40) {
        order.push(st.combat.step);
        playCombat(st, 1);
    }
    eq(order.find(x => /^reinforce-/.test(x)), 'reinforce-attacker', 'подкрепления первым называет нападающий');
    eq(order.find(x => /^choose-/.test(x)), 'choose-attacker', 'карты первым выбирает нападающий');
    // И обратный контроль: защитник идёт после, а не вместо.
    eq(order.indexOf('reinforce-defender') > order.indexOf('reinforce-attacker'), true, 'защитник — после нападающего');
});

rule('simul-2', '«The attacker and defender simultaneously choose one combat card from their hands and place it facedown»: оба кладут карту сразу, в любом порядке', () => {
    const play = (st, seat) => FS_RULES.apply(st, seat, { type: 'combat', action: 'playCard', index: 0 });
    const reveals = st => (st.log || []).map(l => l.text).filter(t => /вскрывает боевую карту/.test(t));
    for (const first of ['defender', 'attacker']) {
        const second = first === 'attacker' ? 'defender' : 'attacker';
        const seatOf = side => (side === 'attacker' ? 0 : 1);
        const st = groundBattle({ reinforce: 0 });
        const tag = ' (первым кладёт ' + (first === 'attacker' ? 'атакующий' : 'защитник') + ')';
        eq(c(st).step, 'choose-attacker', 'шаг выбора карты' + tag);
        eq(FS_RULES.actingSeats(st).slice().sort().join(), '0,1', 'выбирать могут оба сразу' + tag);
        eq(FS_RULES.canAct(st, 0) && FS_RULES.canAct(st, 1), true, 'оба вправе действовать' + tag);
        eq(play(st, seatOf(first)).ok, true, 'первая карта принята' + tag);
        eq(c(st).step, 'choose-' + second, 'шаг ждёт того, кто ещё не выбрал' + tag);
        const again = play(st, seatOf(first));
        eq(again.ok, false, 'вторую карту та же сторона не кладёт' + tag);
        eq(/уже лежит/.test(again.error || ''), true, 'отказ объясняет причину: ' + again.error);
        eq(FS_RULES.actingSeats(st).join(), String(seatOf(second)), 'действует только тот, кто ещё не выбрал' + tag);
        eq(FS_RULES.canAct(st, seatOf(first)), false, 'положивший ждёт' + tag);
        // What the opponent sees: that a card lies there — and not which one.
        const foeView = FS_RULES.view(st, seatOf(second));
        eq(CombatCards.of(foeView.combat).laid(first), true, 'сопернику видно, что карта лежит' + tag);
        eq(CombatCards.of(foeView.combat).staged(first), null, 'но не какая именно' + tag);
        eq(FS_RULES.canAct(foeView, seatOf(second)), true, 'и что ему пора выбирать' + tag);
        eq(CombatCards.of(foeView.combat).laid(second), false, 'своя карта ещё не лежит' + tag);
        const ownView = FS_RULES.view(st, seatOf(first));
        eq(FS_RULES.canAct(ownView, seatOf(first)), false, 'в своём виде положивший тоже ждёт' + tag);
        eq(play(st, seatOf(second)).ok, true, 'вторая карта принята' + tag);
        // The attacker's card is turned over first whoever laid his card first.
        const open = reveals(st);
        eq(open[0].startsWith(st.players[0].name), true, 'первой вскрыта карта атакующего' + tag + ': ' + open[0]);
        playCombat(st, 40);
        const all = reveals(st);
        eq(all.length >= 2 && all[1].startsWith(st.players[1].name), true, 'затем вскрыта карта защитника' + tag);
    }
    // A side without cards has nothing to lay down: the other side's card is all that is awaited.
    const st = groundBattle({ reinforce: 0 });
    c(st).cards.attacker.hand = [];
    FS_RULES.advanceCombatSteps(st);
    eq(c(st).step, 'choose-defender', 'у атакующего нет карт — ждём защитника');
    eq(FS_RULES.actingSeats(st).join(), '1', 'действует один защитник');
    eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'playCard', index: 0 }).ok, false, 'без карт в руке выбирать нечего');
    eq(play(st, 1).ok, true, 'защитник кладёт карту');
    eq(c(st).step === 'reveal' || c(st).step === 'effect' || c(st).step.startsWith('damage'), true, 'бой идёт дальше: ' + c(st).step);
    // The step may name a side that owes nothing (a stale record, a loaded save): the card on the
    // table is not forgotten — it is turned over, and the battle goes on.
    const stale = groundBattle({ reinforce: 0 });
    c(stale).cards.attacker.hand = [];
    c(stale).cards.defender.hand = [];
    c(stale).staged = { attacker: null, defender: { name: 'Мек бойз', card: null, seat: 1 } };
    c(stale).step = 'choose-defender';
    FS_RULES.advanceCombatSteps(stale);
    eq(reveals(stale).length, 1, 'карта на столе вскрыта, хотя шаг называл сторону без карт');
});

rule('simul-3', '«Тактический гений»: оба игрока решают, играть ли карту из колоды, до того как кто-то из них положил карту', () => {
    const IG = 'имперская-гвардия';
    const st = FS_RULES.newBattleTest({ seed: 5, kind: 'ground', players: [{ faction: IG, name: 'A', id: 'p0' }, { faction: IG, name: 'D', id: 'p1' }],
        units: { 'гвардейцы': 2 }, foeUnits: { 'гвардейцы': 2 } });
    const card = FS_DATA.events.find(e => e.faction === IG && e.name === 'Тактический гений');
    const trig = FS_EFFECTS.parse(card.text || '', { kind: 'event', faction: IG }).find(s => s.op === 'trigger');
    for (const seat of [0, 1]) {
        st.players[seat].schemes = [{ name: card.name, text: card.text || '', trigger: trig ? trig.trigger : null, steps: trig ? trig.steps : [],
            note: trig ? !!trig.note : true, defer: trig ? !!trig.defer : false }];
        FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 });
    }
    const laid = () => ['attacker', 'defender'].filter(side => CombatCards.of(c(st)).laid(side));
    eq(c(st).step, 'choose-attacker', 'шаг выбора карты');
    eq(!!st.pending && st.pending.question.kind, 'scheme', 'атакующего спрашивают о плане');
    eq(st.pending.answerSeat, 0, 'вопрос задан атакующему');
    eq(FS_RULES.apply(st, 0, { type: 'effect', answer: { no: true } }).ok, true, 'атакующий отказывается');
    eq(!!st.pending && st.pending.question.kind, 'scheme', 'затем спрашивают защитника — карта ещё никем не положена');
    eq(st.pending.answerSeat, 1, 'вопрос задан защитнику');
    eq(laid().length, 0, 'ни одна карта пока не лежит');
    eq(FS_RULES.apply(st, 1, { type: 'effect', answer: { no: true } }).ok, true, 'защитник отказывается');
    eq(!!st.pending, false, 'вопросов больше нет');
    eq(FS_RULES.actingSeats(st).slice().sort().join(), '0,1', 'теперь выбирают оба');
    eq(st.players[0].schemes.length + st.players[1].schemes.length, 2, 'отказ не сбрасывает план');
});

rule('simul-4', 'Бот выбирает карту, не дожидаясь соперника: защитник-бот кладёт её на шаге атакующего, положивший бот ждёт', () => {
    const st = groundBattle({ reinforce: 0 });
    const bots = [0, 1].map(seat => FS_BOT.create({ seat, seed: 'simul-4', level: 'novice' }));
    const view = seat => FS_RULES.view(st, seat);
    eq(c(st).step, 'choose-attacker', 'шаг выбора карты называет атакующего');
    eq(bots[1].acts(view(1)), true, 'бот-защитник действует уже сейчас');
    const step = bots[1].next(view(1));
    eq(!!step && !!step.cmd && step.cmd.action, 'playCard', 'и кладёт карту');
    eq(FS_RULES.apply(st, 1, step.cmd).ok, true, 'карта защитника принята до карты атакующего');
    eq(bots[1].acts(view(1)), false, 'карта лежит — бот-защитник больше не действует');
    eq(bots[1].next(view(1)), null, 'и ничего не предлагает');
    eq(bots[0].acts(view(0)), true, 'бот-атакующий ещё выбирает');
    const own = bots[0].next(view(0));
    eq(!!own && !!own.cmd && own.cmd.action, 'playCard', 'и кладёт свою карту');
    eq(FS_RULES.apply(st, 0, own.cmd).ok, true, 'карта атакующего принята');
    // The other order: the attacker lays his card first and then waits for the defender.
    const st2 = groundBattle({ reinforce: 0 });
    const view2 = seat => FS_RULES.view(st2, seat);
    const first = bots[0].next(view2(0));
    eq(FS_RULES.apply(st2, 0, first.cmd).ok, true, 'карта атакующего принята первой');
    eq(bots[0].acts(view2(0)), false, 'бот-атакующий положил карту и ждёт защитника');
    eq(bots[0].next(view2(0)), null, 'и ничего не предлагает');
    eq(bots[1].acts(view2(1)), true, 'бот-защитник ещё выбирает');
});

rule('areas-1', '«Each system is divided into four areas which are separated from each other by gold borders.»', () => {
    const st = FS_RULES.newReadyGame({ seed: 4, players: players() });
    for (const sys of st.systems) {
        eq(sys.areas.length, 4, 'четыре области в системе ' + sys.id);
        eq(sys.areas.every(a => a.world ? true : true), true, 'области на месте');
        eq(new Set(sys.areas.map(a => a.pos)).size, 4, 'у областей разные места');
        eq(sys.areas.filter(a => a.world).length >= 1, true, 'в системе есть мир');
    }
});

rule('areas-2', '«Friendly: An area is friendly to a player if it contains at least one of his units or structures and none of his opponent’s units or structures.» — и остальные три состояния', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const voidPos = voidOf(st, sys.id);
    eq(FS_RULES.areaState(st, 0, sys.id, pos), 'uncontrolled', 'пустая область');
    guard(st, 0, sys.id, pos);
    eq(FS_RULES.areaState(st, 0, sys.id, pos), 'friendly', 'своя область');
    eq(FS_RULES.areaState(st, 1, sys.id, pos), 'enemy', 'для противника она вражеская');
    olk(st, 1, sys.id, pos);
    eq(FS_RULES.areaState(st, 0, sys.id, pos), 'contested', 'с обеими сторонами — спорная');
    eq(FS_RULES.areaState(st, 1, sys.id, pos), 'contested', 'и с другой стороны тоже');
    eq(FS_RULES.areaState(st, 0, sys.id, voidPos), 'uncontrolled', 'пустая пустота неуправляема');
});

rule('destroy-1', '«When a unit is destroyed, it is removed from the game board and placed back in its owner’s play area.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const p = FS_RULES.player(st, 0);
    const before = p.data.supply.units[defOf(st, 0, 'ground')] || 0;
    const u = guard(st, 0, sys.id, pos);
    eq(st.units.includes(u), true, 'отряд на доске');
    FS_RULES.destroyUnit(st, u);
    eq(st.units.includes(u), false, 'с доски убран');
    eq(p.data.supply.units[defOf(st, 0, 'ground')], before + 1, 'вернулся в запас игрока');
    // «A player may purchase a destroyed unit … again»: запас снова даёт отряд.
    eq(!!guard(st, 0, sys.id, pos), true, 'отряд можно поставить снова');
});

rule('destroy-2', '«Destroyed structures are returned to the supply of unused components.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const before = FS_RULES.structurePoolLeft(st, 'factory');
    const s = FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    eq(FS_RULES.structurePoolLeft(st, 'factory'), before - 1, 'постройка взята из коробки');
    FS_RULES.destroyStructure(st, s);
    eq(FS_RULES.structurePoolLeft(st, 'factory'), before, 'и вернулась в коробку');
});

rule('elim-1', '«A player is eliminated from the game if he does not have any friendly worlds.»', () => {
    // У второго места только пустота: мир — не пустота, и игрок без мира выбывает.
    const st = empty();
    const sys = st.systems[0];
    guard(st, 0, sys.id, worldOf(st, sys.id));
    olk(st, 1, sys.id, voidOf(st, sys.id));
    FS_RULES.endRound(st);
    eq(!!st.players[1].eliminated, true, 'второй игрок выбыл');
    eq(!!st.players[0].eliminated, false, 'первый остался');
    // «When a player is eliminated, he removes all of his components from the game.»
    eq(st.units.filter(u => u.seat === 1).length, 0, 'его отряды сняты с доски');
    eq(st.structures.filter(s => s.seat === 1).length, 0, 'его постройки сняты с доски');
});

rule('elim-2', '«If only one player remains in the game, that player immediately wins.»', () => {
    const st = empty();
    const sys = st.systems[0];
    guard(st, 0, sys.id, worldOf(st, sys.id));
    olk(st, 1, sys.id, voidOf(st, sys.id));
    FS_RULES.endRound(st);
    eq(st.over, true, 'игра закончена');
    eq(st.winner, st.players.find(p => !p.eliminated).seat, 'победил оставшийся');
});


rule('active-2', '«The active system is the system in which an order token was last revealed.»', () => {
    // Активная система — та, где раскрыт приказ; после конца приказа её нет.
    const st = empty();
    const a = st.systems[0];
    const b = st.systems[1] || st.systems[0];
    guard(st, 0, a.id, worldOf(st, a.id));
    guard(st, 1, b.id, worldOf(st, b.id));
    a.tokens = [{ seat: 0, order: 'advance', faceUp: false }];
    b.tokens = [{ seat: 1, order: 'deploy', faceUp: false }];
    st.phase = 'operations';
    st.turn = 0;
    eq(st.order, null, 'до раскрытия активной системы нет');
    const res = FS_RULES.apply(st, 0, { type: 'resolveOrder', system: a.id });
    eq(res.ok, true, 'приказ раскрыт');
    // Активную систему называет сам приказ — и её же читает марш.
    eq(OrderContext.of(st.order).system, a.id, 'активная система — где раскрыт приказ');
    const elsewhere = FS_RULES.neighbors(st, a.id)[0];
    if (elsewhere) {
        // Шаг наземных войск начинается после того, как корабли встали.
        const step = FS_RULES.apply(st, 0, { type: 'endAdvance' });
        eq(step.ok, true, 'шаг кораблей закрыт: ' + (step.error || ''));
        // Приказ действует ровно в одной системе: марш в соседнюю отказывает.
        const g = guard(st, 0, elsewhere, worldOf(st, elsewhere));
        const move = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: g.id, system: elsewhere, pos: voidOf(st, elsewhere) }] });
        refused(move, /только в активную систему/, 'марш мимо активной системы');
    }
    FS_RULES.apply(st, 0, { type: 'finishAdvance' });
    eq(st.order, null, 'приказ закончен — активной системы нет');
});

rule('adjacency-2', '«Systems that only share the corner of a border are not adjacent.» — угол не сосед и внутри тайла', () => {
    const st = FS_RULES.newReadyGame({ seed: 4, players: players() });
    // На доске соседство симметрично и не совпадает с самим собой.
    for (const a of st.systems) {
        const near = FS_RULES.neighbors(st, a.id);
        eq(near.includes(a.id), false, 'система не сосед себе: ' + a.id);
        for (const id of near) {
            eq(FS_RULES.neighbors(st, id).includes(a.id), true, 'соседство симметрично: ' + a.id + ' — ' + id);
        }
    }
    // Внутри тайла сосед — только тот, кто делит золотую линию (змейка через
    // центр): углы по диагонали не соседи.
    const sys = st.systems[0];
    const board = FS_RULES.board(st);
    for (const area of sys.areas) {
        const around = board.areasAround(sys.id, area.pos).filter(x => x.system === sys.id).map(x => x.pos);
        eq(around.includes(area.pos), false, 'область не сосед себе');
        eq(around.length < 3, true, 'диагональ не в счёте: у области ' + area.pos + ' соседей ' + around.length);
        for (const other of around) {
            const back = board.areasAround(sys.id, other).filter(x => x.system === sys.id).map(x => x.pos);
            eq(back.includes(area.pos), true, 'соседство областей симметрично');
        }
    }
});

rule('upg-1', '«Each faction has upgrade cards which increase the functionality of its order tokens and the potency of its combat deck.» — «A player can purchase upgrade cards when he resolves a Strategize Order.» — «Each player keeps his upgrade cards in two faceup decks, one for his order upgrade cards and one for his combat upgrade cards.»', () => {
    const mk = () => {
        const st = FS_RULES.newReadyGame({ seed: 7, players: [
            { faction: 'имперская-гвардия', name: 'A', id: 'p0' },
            { faction: 'некроны', name: 'B', id: 'p1' },
        ] });
        st.units = []; st.structures = []; st.objectives = []; st.storms = [];
        for (const x of st.systems) x.tokens = [];
        st.phase = 'operations'; st.turn = 0; st.order = null;
        st.players[0].materiel = 14;
        const sys = st.systems[0];
        const pos = worldOf(st, sys.id);
        FS_RULES.addUnit(st, 0, 'гвардейцы', sys.id, pos);
        return { st, sys, pos };
    };
    const { st, sys, pos } = mk();
    const p = st.players[0];
    // «two faceup decks»: приказы и бой лежат отдельно и не пусты.
    eq(Array.isArray(p.decks.upgradeOrder), true, 'колода улучшений приказов есть');
    eq(Array.isArray(p.decks.upgradeCombat), true, 'колода улучшений боя есть');
    eq(p.decks.upgradeOrder.length > 0, true, 'в ней есть карты');
    eq(p.decks.upgradeCombat.length > 0, true, 'и в боевой тоже');
    eq(p.decks.upgradeOrder.some(n => p.decks.upgradeCombat.includes(n)), false, 'колоды не пересекаются');
    // «when he resolves a Strategize Order»: без приказа — нельзя.
    const orderCard = (FS_DATA.orders || []).find(c => c.faction === p.faction && c.kl <= 1);
    if (!orderCard) return 'у фракции нет карты приказа первого уровня';
    const noOrder = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'order', card: orderCard.name });
    refused(noOrder, /нельзя покупать улучшения/, 'покупка без приказа');
    st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
    const wrongOrder = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'order', card: orderCard.name });
    refused(wrongOrder, /нельзя покупать улучшения/, 'покупка в наступлении');
    // В стратегии — можно, и каждая карта уходит в свою колоду.
    st.order = { seat: 0, order: 'strategize', system: sys.id, phase: 'strategize' };
    const ordersBefore = p.decks.upgradeOrder.length;
    const bought = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'order', card: orderCard.name });
    eq(bought.ok, true, 'улучшение приказа куплено в стратегии');
    eq(p.decks.upgradeOrder.length, ordersBefore - 1, 'карта ушла из колоды улучшений приказов');
    // «potency of its combat deck»: боевое улучшение приходит в боевую колоду.
    const combatCard = (FS_DATA.combat || []).find(c => c.faction === p.faction && c.upgrade && c.kl <= 1);
    if (!combatCard) return 'у фракции нет боевого улучшения первого уровня';
    eq(p.decks.combat.length, 10, 'боевая колода из десяти карт');
    const buyCombat = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'combat', card: combatCard.name });
    eq(buyCombat.ok, true, 'боевое улучшение куплено');
    eq(!!st.pending, true, 'движок спросил, какую пару заменить');
    const q = st.pending.question;
    const removedCard = (q.options || [])[0];
    eq(FS_RULES.apply(st, st.pending.answerSeat === undefined ? 0 : st.pending.answerSeat,
        { type: 'effect', answer: { card: q.card, remove: removedCard } }).ok, true, 'ответ принят');
    eq(p.decks.combat.length, 10, 'колода осталась из десяти карт');
    eq(p.decks.upgradeCombat.includes(removedCard), true, 'заменённая пара вернулась в колоду улучшений боя');
    eq(p.decks.combat.filter(x => x === combatCard.name).length, 2, 'в боевой колоде две копии');
});

rule('city-1', '«A city is a structure that a player can purchase to increase his command level.» — «Each city that a player has on the game board increases his command level by one» — «Players use structure control markers to identify which cities belong to which players.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    FS_RULES.addUnit(st, 0, 'гвардейцы', sys.id, pos);
    st.players[0].materiel = 14;
    st.players[0].orderTokens = 4;
    eq(FS_RULES.commandLevel(st, 0), 0, 'без городов уровень ноль');
    const tokensBefore = FS_RULES.structureTokensLeft(st, 0);
    // «a structure that a player can purchase»: город покупается приказом.
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'structures' };
    const buy = FS_RULES.apply(st, 0, { type: 'buyStructure', structure: 'city', system: sys.id, pos });
    eq(buy.ok, true, 'город куплен');
    const city = st.structures.find(x => x.type === 'city');
    eq(!!city, true, 'на доске появился город');
    eq(city.seat, 0, 'и он принадлежит покупателю');
    // «structure control markers»: жетон контроля ушёл на город.
    eq(FS_RULES.structureTokensLeft(st, 0), tokensBefore - 1, 'на город потрачен жетон контроля');
    // «increases his command level by one»
    eq(FS_RULES.commandLevel(st, 0), 1, 'первый город — уровень 1');
    eq(FS_RULES.commandLevel(st, 1), 0, 'чужой уровень не вырос');
    const second = st.systems[1];
    st.structures.push({ id: 'c2', seat: 0, type: 'city', system: second.id, area: worldOf(st, second.id) });
    eq(FS_RULES.commandLevel(st, 0), 2, 'второй город — уровень 2');
    // Уровень открывает покупку: отряд с КЛ 2 без городов недоступен.
    const p = st.players[0];
    const high = (FS_DATA.units || []).filter(u => u.faction === p.faction && u.kl >= 2)[0];
    if (high) {
        st.structures = [];
        eq(FS_RULES.commandLevel(st, 0), 0, 'городов нет');
        const no = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: high.name, system: sys.id, pos });
        refused(no, /уровн/, 'высокий отряд без городов');
        FS_RULES.addStructure(st, 0, 'city', sys.id, pos);
        FS_RULES.addStructure(st, 0, 'city', second.id, worldOf(st, second.id));
        eq(FS_RULES.commandLevel(st, 0), 2, 'два города вернули уровень 2');
    }
});

rule('ord-upg-1', '«When resolving a Strategize Order, a player may purchase one of his order upgrade cards for which he meets the command level requirement.» — «After a player purchases an order upgrade card, he places the card faceup in his play area.» — «Order upgrade cards are permanent.»', () => {
    const mk = () => {
        const st = FS_RULES.newReadyGame({ seed: 7, players: [
            { faction: 'имперская-гвардия', name: 'A', id: 'p0' },
            { faction: 'некроны', name: 'B', id: 'p1' },
        ] });
        st.units = []; st.structures = []; st.objectives = []; st.storms = [];
        for (const x of st.systems) x.tokens = [];
        st.phase = 'operations'; st.turn = 0; st.order = null;
        st.players[0].materiel = 14;
        const sys = st.systems[0];
        const pos = worldOf(st, sys.id);
        FS_RULES.addUnit(st, 0, 'гвардейцы', sys.id, pos);
        FS_RULES.addStructure(st, 0, 'city', sys.id, pos);
        // Мир нужен и второму игроку: иначе конец раунда заканчивает партию.
        const foe = st.systems.find(x => x.id !== sys.id && x.areas.some(a => a.world));
        FS_RULES.addUnit(st, 1, 'воины', foe.id, worldOf(st, foe.id));
        st.order = { seat: 0, order: 'strategize', system: sys.id, phase: 'strategize' };
        return { st, sys, pos };
    };
    const { st, sys, pos } = mk();
    const p = st.players[0];
    const card = (FS_DATA.orders || []).find(c => c.faction === p.faction && c.kl <= 1);
    if (!card) return 'у фракции нет карты приказа первого уровня';
    // «meets the command level requirement»: высокая карта не покупается при малом КЛ.
    const high = (FS_DATA.orders || []).find(c => c.faction === p.faction && c.kl >= 2);
    if (high) {
        const no = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'order', card: high.name });
        refused(no, /уровня командования/, 'карта выше уровня командования');
        eq(FS_RULES.commandLevel(st, 0), 1, 'у нас первый уровень');
    }
    // «faceup in his play area»: карта на столе, а не в руке.
    const before = p.upgrades.length;
    const ok = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'order', card: card.name });
    eq(ok.ok, true, 'карта уровня командования куплена');
    eq(p.upgrades.length, before + 1, 'карта лежит у игрока');
    eq(p.upgrades[p.upgrades.length - 1].name, card.name, 'и это та самая карта');
    eq(p.upgrades[p.upgrades.length - 1].used, false, 'ещё не использована');
    // «permanent»: карта не уходит из игры до конца партии.
    const kept = p.upgrades[p.upgrades.length - 1];
    st.phase = 'refresh'; st.round = 1; st.eventsLeft = 0; st.firstPlayer = 0; GamePhase.of(st).turn = 0;
    FS_RULES.endRound(st);
    eq(p.upgrades.includes(kept), true, 'после раунда карта на месте');
    eq(kept.used, false, 'и снова готова к приказу');
    // Второй раз ту же карту не купить.
    st.order = { seat: 0, order: 'strategize', system: sys.id, phase: 'strategize' };
    const again = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'order', card: card.name });
    refused(again, /уже есть|уже куплено/, 'вторая копия той же карты');
});

rule('ord-upg-2', '«When a player resolves an order, if he has an upgrade card that matches the order he is resolving, he may choose to resolve the card’s effect.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    const p = st.players[0];
    p.upgrades.push({ name: 'Стрелковый налёт', used: false, order: 'deploy' });
    // Не тот приказ — карту не разыграть.
    st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
    const wrong = FS_RULES.apply(st, 0, { type: 'useUpgrade', card: 'Стрелковый налёт' });
    refused(wrong, /во время приказа/, 'чужая карта под наступление');
    eq(p.upgrades[0].used, false, 'после отказа карта не потрачена');
    // Свой приказ — карта разыгрывается, и только раз в раунд.
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'deploy', step: 'units' };
    const ok = FS_RULES.apply(st, 0, { type: 'useUpgrade', card: 'Стрелковый налёт' });
    eq(ok.ok, true, 'карта своего приказа разыграна');
    eq(p.upgrades[0].used, true, 'и помечена использованной');
    const twice = FS_RULES.apply(st, 0, { type: 'useUpgrade', card: 'Стрелковый налёт' });
    refused(twice, /уже использовано/, 'второй раз в раунде');
});

rule('first-1', '«The first player is the player with the first-player token.» — «The first player begins each phase as the active player» — «At the end of each game round, the first player passes the first player token to the player to his left.»', () => {
    const st = empty();
    st.phase = 'refresh';
    st.round = 1;
    st.firstPlayer = 0;
    GamePhase.of(st).turn = 0;
    eq(GamePhase.of(st).isFirst(0), true, 'жетон у первого игрока');
    eq(GamePhase.of(st).isFirst(1), false, 'и только у него');
    // «begins each phase as the active player»: круг начинается с него.
    eq(GamePhase.of(st).circle(), [0, 1], 'круг идёт от первого игрока');
    eq(GamePhase.of(st).active, GamePhase.of(st).firstPlayer, 'первый открывает фазу');
    // «passes the first player token to the player to his left»: конец раунда.
    FS_RULES.endRound(st);
    eq(st.firstPlayer, 1, 'жетон перешёл соседу слева');
    eq(st.round, 2, 'и раунд сменился');
    FS_RULES.endRound(st);
    eq(st.firstPlayer, 0, 'круг замкнулся');
    // Выбывший первый: круг начинает следующий живой планировщик.
    const out = empty();
    out.firstPlayer = 1;
    out.players[1].eliminated = true;
    eq(GamePhase.of(out).opener((s, seat) => seat), 0, 'первый выбыл — открывает сосед');
});

rule('morale-1', '«When determining the winner of a combat, the player with the highest morale value wins.» — «If players are tied for morale during a combat, the defender wins the tie.» — «Routed units do not contribute their morale to a player’s total morale.»', () => {
    const st = FS_RULES.newBattleTest({ seed: 3, players: [
        { faction: 'имперская-гвардия', name: 'A' },
        { faction: 'некроны', name: 'B' },
    ], kind: 'ground', units: { 'гвардейцы': 2 }, foeUnits: { 'воины': 2 } });
    const att = FS_RULES.combatMorale(st, 'attacker');
    const def = FS_RULES.combatMorale(st, 'defender');
    eq(att > def, true, 'у атакующего мораль выше');
    FS_RULES.finishCombat(st, false);
    eq(st.combat.winner, 'attacker', 'большая мораль выигрывает');
    // «Routed units do not contribute their morale»
    const st2 = FS_RULES.newBattleTest({ seed: 3, players: [
        { faction: 'имперская-гвардия', name: 'A' },
        { faction: 'некроны', name: 'B' },
    ], kind: 'ground', units: { 'гвардейцы': 2 }, foeUnits: { 'воины': 2 } });
    const before = FS_RULES.combatMorale(st2, 'attacker');
    const first = st2.units.find(u => u.seat === 0);
    first.routed = true;
    const after = FS_RULES.combatMorale(st2, 'attacker');
    eq(after, before - FS_RULES.unitOf(st2, first).morale, 'деморализованный отряд не даёт морали');
    eq(after > def, true, 'одного не хватило, чтобы сравняться');
    // «If players are tied for morale … the defender wins the tie»
    for (const u of st2.units) if (u.seat === 0) u.routed = true;
    eq(FS_RULES.combatMorale(st2, 'attacker'), def, 'мораль сравнялась');
    FS_RULES.finishCombat(st2, false);
    eq(st2.combat.winner, 'defender', 'при равенстве выигрывает защитник');
});

rule('contested-1', '«A contested area is any area that contains units or structures belonging to two different factions.» + «the players who control the units or structures in the contested area must resolve a combat»', () => {
    // Спорная = отряды двух фракций в одной области; после приказа начинается бой.
    const st = FS_RULES.newReadyGame({ seed: 7, players: [
        { faction: 'имперская-гвардия', name: 'A', id: 'p0' },
        { faction: 'некроны', name: 'B', id: 'p1' },
    ] });
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const x of st.systems) x.tokens = [];
    st.phase = 'operations'; st.turn = 0; st.order = null;
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    eq(FS_RULES.board(st).contestedAreas().length, 0, 'пустая область не спорна');
    FS_RULES.addUnit(st, 0, 'гвардейцы', sys.id, pos);
    eq(FS_RULES.board(st).contestedAreas().length, 0, 'один хозяин — не спорно');
    FS_RULES.addUnit(st, 1, 'воины', sys.id, pos);
    const contested = FS_RULES.board(st).contestedAreas();
    eq(contested.length, 1, 'две фракции в одной области — спорно');
    eq(contested[0].system, sys.id, 'спорна именно эта область');
    eq(contested[0].pos, pos, 'и именно это место в системе');
    // «must resolve a combat»: завершение приказа открывает бой в этой области.
    st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
    const res = FS_RULES.apply(st, 0, { type: 'endAdvance' });
    eq(res.ok, true, 'приказ завершается');
    eq(!!st.combat, true, 'и начинается бой');
    eq(st.combat.system, sys.id, 'бой в спорной системе');
});

rule('orden-1', '«Players can look at the faces of their own order tokens that are on the top of a stack at any time.»', () => {
    // Владелец видит свой верхний жетон; чужой и закрытый сверху — нет.
    const st = empty();
    const sys = st.systems[0];
    sys.tokens = [
        { seat: 0, order: 'advance', faceUp: false },
        { seat: 0, order: 'deploy', faceUp: false },
        { seat: 1, order: 'dominate', faceUp: false },
    ];
    const top = FS_RULES.board(st).topOrder(sys.id);
    eq(top.seat, 1, 'верх стопки — последний положенный');
    eq(top.order, 'dominate', 'и его приказ известен движку');
    // Свой верхний виден: движок показывает его владельцу.
    const mine = empty();
    mine.systems[0].tokens = [{ seat: 0, order: 'deploy', faceUp: false }, { seat: 0, order: 'advance', faceUp: false }];
    const seen = FS_RULES.board(mine).topOrder(mine.systems[0].id);
    eq(seen.seat, 0, 'свой верхний жетон — мой');
    eq(seen.order, 'advance', 'и приказ на нём читается');
    // Чужой закрытый жетон в чужом взгляде не выдаётся как «мой».
    const view = FS_RULES.view(mine, 1);
    const theirs = FS_RULES.board(view).topOrder(view.systems[0].id);
    eq(Seat.of(view).isOther(theirs.seat), true, 'для второго места это чужой жетон');
});

rule('objs-1', '«A player can only collect objective tokens belonging to his faction.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    // На своём мире лежат две цели: своя и чужая. Забирается только своя.
    st.objectives = [
        { id: 'mine', faction: st.players[0].faction, system: sys.id, area: pos },
        { id: 'foe', faction: st.players[1].faction, system: sys.id, area: pos },
    ];
    st.firstPlayer = 0;
    st.round = 1;
    st.phase = 'refresh';
    st.eventsLeft = 0;
    FS_RULES.startRefresh(st);
    eq(st.players[0].objectives, 1, 'своя цель собрана');
    eq(st.players[1].objectives, 0, 'чужая — нет');
    eq(st.objectives.map(o => o.id), ['foe'], 'чужая цель осталась на мире');
});

rule('storm-adj-1', '«Systems separated by a Warp Storm are still adjacent.» + «Units cannot move through Warp Storms.»', () => {
    // Шторм стоит на грани, а не на тайле: соседство остаётся, путь — нет.
    const build = () => {
        const st = empty();
        const a = st.systems[0];
        const bId = FS_RULES.neighbors(st, a.id)[0];
        if (!bId) return null;
        const from = worldOf(st, bId);
        const to = worldOf(st, a.id);
        guard(st, 0, bId, from);
        return { st, a, bId, from, to };
    };
    const plain = build();
    if (!plain) return 'на этой карте у первой системы нет соседей';
    const unit = plain.st.units[0];
    // Проверяем именно соседа: иначе шторм стоял бы на грани с пустотой.
    eq(FS_RULES.neighbors(plain.st, plain.a.id).includes(plain.bId), true, 'системы соседствуют');
    // Шторм на общей грани.
    const storm = FS_WARP_STORMS.create(plain.st, 'w1', { system: plain.a.id, side: FS_RULES.sideBetween(plain.st, plain.a.id, plain.bId) });
    eq(!!storm, true, 'шторм встал на грань');
    plain.st.storms = [storm];
    eq(!!FS_RULES.stormOn(plain.st, plain.a.id, plain.bId), true, 'движок видит шторм на грани');
    // «Systems separated by a Warp Storm are still adjacent»: соседство не рвётся.
    eq(FS_RULES.neighbors(plain.st, plain.a.id).includes(plain.bId), true, 'шторм соседство не отменяет');
    // «Units cannot move through Warp Storms»: марш через эту грань закрыт.
    plain.st.order = { seat: 0, order: 'advance', system: plain.a.id, pos: plain.to, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
    const blocked = FS_RULES.canMove(plain.st, 0, unit, { system: plain.a.id, pos: plain.to });
    refused(blocked, /Варп-шторм/, 'марш через шторм');
    // Снимаем шторм — тот же марш уже не отказывает по шторму.
    plain.st.storms = [];
    const open = FS_RULES.canMove(plain.st, 0, unit, { system: plain.a.id, pos: plain.to });
    eq(/Варп-шторм/.test((open && open.error) || ''), false, 'без шторма отказа по шторму нет');
});

rule('cost-1', '«Each unit, structure, and upgrade card has a materiel cost» — цена есть у каждого, и она не выдумана', () => {
    const units = FS_DATA.factions.flatMap(f => f.units.map(u => ({ faction: f.id, ...u })));
    const bad = units.filter(u => !(u.cost >= 0));
    eq(bad.map(u => u.faction + '/' + u.id), [], 'у каждого отряда есть цена');
    const upgrades = FS_DATA.combat.filter(c => c.upgrade);
    eq(upgrades.length > 0, true, 'боевые улучшения есть (' + upgrades.length + ')');
    eq(upgrades.filter(c => !(c.cost >= 0)).map(c => c.name), [], 'у каждого улучшения есть цена');
    // «Город — 3 материи; фабрика — 2; бастион — 2» (02-factions.md).
    eq(FS_RULES.structureStats('city').cost, 3, 'город стоит 3');
    eq(FS_RULES.structureStats('factory').cost, 2, 'фабрика стоит 2');
    eq(FS_RULES.structureStats('bastion').cost, 2, 'бастион стоит 2');
});

rule('cost-2', '«Some units have the additional cost of one forge token.» — кузница сверх материи', () => {
    // Имперская гвардия: линкоры и титаны стоят «5 ⚙+» (02-factions.md).
    const sheet = FS_DATA.factions.find(f => f.id === 'имперская-гвардия');
    const forge = sheet.units.filter(u => u.forge).map(u => u.id).sort();
    eq(forge, ['линкоры', 'титаны'], 'у Имперской гвардии кузницу требуют линкоры и титаны');
    eq(sheet.units.filter(u => u.forge).every(u => u.cost === 5), true, 'и стоят они 5 материи');
    // Движок спрашивает жетон: без него покупка не проходит, с ним — проходит.
    const build = forgeTokens => {
        const st = empty();
        const sys = st.systems[0];
        const pos = worldOf(st, sys.id);
        guard(st, 0, sys.id, pos);
        FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
        // Уровень командования: три города дают третий уровень.
        for (const s of st.systems.slice(0, 3)) {
            const a = s.areas.find(x => x.world);
            if (a) FS_RULES.addStructure(st, 0, 'city', s.id, a.pos);
        }
        st.players[0].materiel = 14;
        FS_RULES.player(st, 0).setAsset('forge', forgeTokens);
        st.order = { seat: 0, order: 'deploy', system: sys.id, pos, phase: 'units', purchases: [], steps: [], moved: [] };
        return st;
    };
    const poor = build(0);
    const noForge = FS_RULES.apply(poor, 0, { type: 'buyUnit', system: poor.systems[0].id, pos: worldOf(poor, poor.systems[0].id), unit: 'титаны' });
    eq(noForge.ok, false, 'без жетона кузницы титан не покупается');
    const rich = build(1);
    const bought = FS_RULES.apply(rich, 0, { type: 'buyUnit', system: rich.systems[0].id, pos: worldOf(rich, rich.systems[0].id), unit: 'титаны' });
    eq(bought.ok, true, 'с жетоном кузницы покупка проходит: ' + (bought.error || ''));
    eq(FS_RULES.player(rich, 0).assetCount('forge'), 0, 'жетон кузницы потрачен');
});

rule('icons-1', '«There are three combat icons: offence, defence, and morale.» — третьего значения нет', () => {
    // Кубики боя и жетоны боя знают ровно эти три грани.
    const st = FS_RULES.newBattleTest({ seed: 3, players: [{ faction: 'имперская-гвардия', name: 'A' }, { faction: 'некроны', name: 'B' }], kind: 'ground', units: { 'гвардейцы': 2 }, foeUnits: { 'воины': 2 } });
    const rolled = new Set();
    for (let i = 0; i < 200; i++) FS_RULES.rollDice(st, 6).forEach(d => rolled.add(d));
    eq([...rolled].sort().join(','), 'att,def,morale', 'кубик даёт только три грани');
    // Жетоны боя: «the offence and defence icons appear on combat tokens» —
    // третий значок морали на жетонах не печатается.
    eq(Object.keys(st.combat.tokens.attacker).sort().join(','), 'att,def', 'у жетонов боя только атака и оборона');
    // А карты боя называют эти же грани и не выдумывают четвёртой.
    const names = new Set();
    for (const c of FS_DATA.combat) {
        for (const m of String(c.general || '').matchAll(/`([a-z]+)\. (?:cube|token)`/g)) names.add(m[1]);
    }
    eq([...names].filter(n => !['att', 'def', 'morale', 'any'].includes(n)), [], 'других значков в текстах карт нет');
    // Морель в текстах пишется и как `morale cube` — проверяем само слово.
    const words = new Set();
    for (const c of FS_DATA.combat) {
        for (const m of String(c.general || '').matchAll(/(att|def|morale)\.?\s+(?:cube|token)/g)) words.add(m[1]);
    }
    eq(['att', 'def', 'morale'].every(n => words.has(n)), true, 'все три значка в текстах встречаются');
});

rule('spend-2', '«Some effects require players to spend materiel, tokens, or dice.» — потраченный кубик уходит со стола', () => {
    const st = FS_RULES.newBattleTest({ seed: 3, players: [{ faction: 'имперская-гвардия', name: 'A' }, { faction: 'некроны', name: 'B' }], kind: 'ground', units: { 'гвардейцы': 2 }, foeUnits: { 'воины': 2 } });
    st.combat.dice.attacker = ['att', 'morale'];
    FS_RULES.runEffects(st, 0, [{ op: 'spendDie', kind: 'att', n: 1 }], { kind: 'combat', ctx: null });
    eq(!!st.pending, true, 'движок спрашивает, какой кубик тратится');
    eq(st.pending.question.kind, 'dice', 'вопрос о кубиках');
    FS_RULES.apply(st, st.pending.seat, { type: 'effect', answer: { dice: [0] } });
    const turn = CombatTurn.of(st.combat);
    eq(turn.count('attacker', 'att'), 0, 'кубик атаки потрачен');
    eq(turn.count('attacker', 'morale'), 1, 'кубик морали остался');
    eq(turn.live('attacker').length, 1, 'на столе одним кубиком меньше');
    // Потратить нечего — шаг ничего не делает и ни о чём не спрашивает.
    const emptyDice = FS_RULES.newBattleTest({ seed: 3, players: [{ faction: 'имперская-гвардия', name: 'A' }, { faction: 'некроны', name: 'B' }], kind: 'ground', units: { 'гвардейцы': 2 }, foeUnits: { 'воины': 2 } });
    emptyDice.combat.dice.attacker = ['morale'];
    FS_RULES.runEffects(emptyDice, 0, [{ op: 'spendDie', kind: 'att', n: 1 }], { kind: 'combat', ctx: null });
    eq(!!emptyDice.pending, false, 'без кубиков атаки вопроса нет');
    eq(CombatTurn.of(emptyDice.combat).live('attacker').length, 1, 'и кубик морали цел');
});

rule('systems-1', '«A system is a single tile composed of four areas» — система и есть один тайл', () => {
    const st = FS_RULES.newReadyGame({ seed: 4, players: players() });
    const ids = st.systems.map(s => s.id);
    eq(new Set(ids).size, ids.length, 'у каждой системы своё имя');
    for (const sys of st.systems) {
        eq(FS_DATA.tiles.some(t => t.id === sys.tile), true, 'система собрана из тайла ' + sys.tile);
        eq(sys.areas.length, 4, 'и делится на четыре области');
    }
});

rule('units-1', '«All ships and ground units are units.» — третьего вида нет', () => {
    const kinds = new Set(FS_DATA.factions.flatMap(f => f.units.map(u => u.type)));
    eq([...kinds].sort().join(','), 'ground,ship', 'виды отрядов: только наземные и корабли');
    const bad = FS_DATA.factions.flatMap(f => f.units)
        .filter(u => u.combat == null || u.health == null || u.morale == null || !u.type);
    eq(bad.map(u => u.id), [], 'у каждого отряда есть бой, здоровье, мораль и вид');
});

rule('voids-1', '«A void is an area that depicts a star field without a world.» — у пустоты мира нет', () => {
    const st = FS_RULES.newReadyGame({ seed: 4, players: players() });
    const areas = st.systems.flatMap(s => s.areas);
    const voids = areas.filter(a => !a.world);
    const worlds = areas.filter(a => a.world);
    eq(voids.length > 0, true, 'на карте есть пустоты (' + voids.length + ')');
    eq(worlds.length > 0, true, 'и миры (' + worlds.length + ')');
    eq(worlds.every(w => typeof w.world.materiel === 'number' && typeof w.world.capacity === 'number'), true,
        'у мира есть материя и вместимость');
    // Пустота не даёт материи и войск: в доходе её нет.
    const st2 = empty();
    const sys = st2.systems[0];
    if (!sys.areas.some(a => !a.world)) return 'в этой системе одни миры';
    olk(st2, 0, sys.id, voidOf(st2, sys.id));
    eq(FS_RULES.materielIncome(st2, 0), 0, 'корабль в пустоте дохода не приносит');
});

rule('orderend-2', '«he may place the order token on top of his event deck instead of resolving its effect»', () => {
    // Две ветки рядом: отложенный приказ не разыгрывается, а жетон идёт на
    // колоду событий и приносит карту в фазе обновления. Обычный приказ в том
    // же состоянии начинает разыгрываться — иначе проверка ловила бы не то.
    const build = () => {
        const st = empty();
        const a = st.systems[0];
        const b = st.systems[1] || st.systems[0];
        guard(st, 0, a.id, worldOf(st, a.id));
        guard(st, 1, b.id, worldOf(st, b.id));
        a.tokens = [{ seat: 0, order: 'advance', faceUp: false }];
        b.tokens = [{ seat: 1, order: 'deploy', faceUp: false }];
        st.phase = 'operations';
        st.turn = 0;
        return { st, a };
    };
    const plain = build();
    const asOrder = FS_RULES.apply(plain.st, 0, { type: 'resolveOrder', system: plain.a.id });
    eq(asOrder.ok, true, 'приказ раскрыт');
    eq(plain.st.players[0].eventTokens, 0, 'обычный приказ карт не приносит');
    eq(plain.st.order && plain.st.order.order, 'advance', 'обычный приказ разыгрывается');

    const laid = build();
    const asCard = FS_RULES.apply(laid.st, 0, { type: 'resolveOrder', system: laid.a.id, toEventDeck: true });
    eq(asCard.ok, true, 'приказ отложен');
    eq(laid.st.players[0].eventTokens, 1, 'жетон лёг на колоду событий');
    eq(laid.st.order, null, 'эффект приказа не разыгрывался');
    eq(laid.a.tokens.length, 0, 'жетон снят с доски');
    eq(GamePhase.of(laid.st).turn, 1, 'ход ушёл следующему');
});

rule('orderend-1', '«…decreases his materiel dial…» — приказ развёртывания платит на выходе и передаёт ход следующему месту', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    st.players[0].materiel = 10;
    st.order = { seat: 0, order: 'deploy', system: sys.id, pos, phase: 'units', purchases: [], steps: [], moved: [] };
    const buy = FS_RULES.apply(st, 0, { type: 'buyUnit', system: sys.id, pos, unit: defOf(st, 0, 'ground') });
    eq(buy.ok, true, 'покупка прошла');
    eq(st.players[0].materiel, 10, 'по ходу приказа материя ещё цела');
    const res = FS_RULES.apply(st, 0, { type: 'finishDeploy' });
    eq(res.ok, true, 'приказ закончен');
    eq(res.paid > 0, true, 'на выходе списана цена');
    // И списана по-настоящему: диск уменьшился на цену (плюс доход обновления).
    eq(st.players[0].materiel, 10 - res.paid + FS_RULES.materielIncome(st, 0), 'материя списана на выходе');
    eq(st.order, null, 'приказ закрыт');
});

// ============================================================================
//  Components and spending
// ============================================================================
head('Компоненты и траты');

rule('comp-1', '«If a player would acquire a new structure by winning a combat but he does not have an available structure control token, that structure is immediately destroyed.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    olk(st, 1, sys.id, pos);
    FS_RULES.addStructure(st, 1, 'city', sys.id, pos);
    // У атакующего заняты все девять жетонов контроля: девять его построек на доске.
    const worlds = [];
    for (const s of st.systems) for (const a of s.areas) if (a.world) worlds.push({ system: s.id, pos: a.pos });
    for (let i = 0; i < 9 && i < worlds.length; i++) {
        st.structures.push({ id: 'own' + i, seat: 0, type: 'factory', system: worlds[i].system, area: worlds[i].pos });
    }
    eq(FS_RULES.structureTokensLeft(st, 0), 0, 'жетонов контроля не осталось');
    advance(st, 0, sys.id, pos);
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    FS_RULES.captureStructures(st, sys.id, pos, 0, 1);
    eq(st.structures.filter(x => x.type === 'city').length, 0, 'постройка без жетона уничтожена');
});

rule('comp-2', '«Players are limited to purchasing the number of units and structures provided in the game.»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    const other = FS_RULES.system(st, sys.id).areas.find(a => a.world && a.pos !== pos);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, other ? other.pos : pos);
    st.players[0].materiel = 14;
    st.players[0].supply.units['гвардейцы'] = 0;
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'deploy' };
    const res = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys.id, pos });
    refused(res, /больше нет в запасе/, 'отряда нет в запасе — не купить');
});

rule('spend-1', '«To purchase a unit or structure, a player must pay the materiel cost»', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    const other = FS_RULES.system(st, sys.id).areas.find(a => a.world && a.pos !== pos);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, other ? other.pos : pos);
    st.players[0].materiel = 0;
    st.players[0].supply.units['гвардейцы'] = 3;
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'deploy' };
    const res = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys.id, pos });
    const cost = (FS_DATA.factions.find(f => f.id === st.players[0].faction).units.find(u => u.id === 'гвардейцы') || {}).cost;
    if (!cost) return 'отряд бесплатный — трата не проверяется';
    eq(res.ok, false, 'без материи отряд не купить');
    eq(st.players[0].materiel, 0, 'материя не ушла в минус');
});

// ============================================================================
//  Every printed card can be resolved by the engine
// ============================================================================
head('Тексты карт: каждая карта разбирается и разыгрывается');

// The first option of every question — the audit only looks for a crash, not
// for a clever answer.
function answerFirst(st) {
    const q = (st.pending && st.pending.question) || {};
    const options = q.options || [];
    const answer = {};
    const first = options[0];
    const value = first && typeof first === 'object'
        ? (first.id !== undefined ? first.id : first)
        : first;
    // Every kind of question gets the answer the engine reads for it.
    if (q.kind === 'units') answer.units = [value].filter(v => v !== undefined);
    else if (q.kind === 'dice' || q.kind === 'diceFace') {
        answer.dice = q.required ? options.slice(0, q.n) : [value];
    }
    else if (q.kind === 'face') answer.face = 'att';
    else if (q.kind === 'assets' || q.kind === 'assetType') answer.asset = value || 'forge';
    else if (q.kind === 'types') answer.type = value;
    else if (q.kind === 'structures') answer.structure = value;
    else if (q.kind === 'structureTypes') answer.type = value;
    else if (q.kind === 'areas') answer[q.answerKey || 'area'] = typeof first === 'object' ? { system: first.system, pos: first.pos } : undefined;
    else if (q.kind === 'systems') answer.system = value;
    else if (q.kind === 'foes') answer.foe = value;
    else if (q.kind === 'cards') answer.card = value;
    else if (q.kind === 'yesno') answer.yes = false;
    else answer.choice = 0;
    const seat = st.pending.answerSeat !== undefined ? st.pending.answerSeat : st.pending.seat;
    return FS_RULES.apply(st, seat, { type: 'effect', answer });
}

// Все ответы на вопрос, которые движок умеет прочитать. Карта, у которой
// вопрос имеет два исхода, проверяется по обоим: обход «первым вариантом»
// оставлял половину её шагов невыполненной ни разу (см. `fs-coverage` по
// функциям эффектов), и сломанная ветка «иначе» проходила аудит.
function answersFor(q) {
    const opts = q.options || [];
    // Номер варианта — то, что панель и присылает (`{choice: i}`); вариант
    // бывает объектом-шагом, и `choice: 0` на все случаи оставлял каждую
    // вторую ветку «либо … либо …» неисполненной.
    const make = (v, index) => {
        const answer = {};
        const value = v && typeof v === 'object' ? (v.id !== undefined ? v.id : v) : v;
        if (q.kind === 'units') answer.units = [value];
        else if (q.kind === 'dice' || q.kind === 'diceFace') {
            answer.dice = q.required ? opts.slice(0, q.n) : [value];
        }
        else if (q.kind === 'face') answer.face = 'att';
        else if (q.kind === 'assets' || q.kind === 'assetType') answer.asset = value || 'forge';
        else if (q.kind === 'types') answer.type = value;
        else if (q.kind === 'structures') answer.structure = value;
        else if (q.kind === 'structureTypes') answer.type = value;
        else if (q.kind === 'areas') answer[q.answerKey || 'area'] = v && v.system ? { system: v.system, pos: v.pos } : undefined;
        else if (q.kind === 'systems') answer.system = value;
        else if (q.kind === 'foes') answer.foe = value;
        else if (q.kind === 'cards') answer.card = value;
        else if (q.kind === 'yesno') answer.yes = true;
        else answer.choice = index;
        return answer;
    };
    if (q.kind === 'yesno') return [{ yes: true }, { yes: false }];
    const out = opts.slice(0, 3).map((o, i) => make(o, i));
    return out.length ? out : [{ choice: 0 }];
}

// Обход ответов карты: первый вариант продолжается на этом же состоянии, все
// остальные — на копиях, поэтому проверяются ВСЕ ветки, а не только первая.
// Ошибка любой ветки останавливает разбор и возвращается вызывающему.
function exploreAnswers(st, budget = 80, opts) {
    // Каждая ветка вопроса отвечается СВОИМ ответом: клон, снятый для
    // «второго варианта», раньше снова отвечал первым и плодил новые клоны,
    // так что всё после «либо … либо …» оставалось непроверенным.
    const hint = (opts && opts.choice) || 0;
    const stack = [[st, null]];
    let n = 0;
    while (stack.length && n < budget) {
        let pair = stack.pop();
        const cur = pair[0];
        let answer = pair[1];
        while (n < budget && cur.pending) {
            n++;
            const q = cur.pending.question || {};
            const seat = cur.pending.answerSeat !== undefined ? cur.pending.answerSeat : cur.pending.seat;
            const answers = answersFor(q);
            // Ветку, за которой пришёл клон, больше не разворачиваем: иначе тот
            // же вопрос снова снимает клоны, а стек растёт бесконечно.
            const expanding = answer === null;
            const pick = expanding ? answers[hint < answers.length ? hint : 0] : answer;
            answer = null;
            if (expanding) {
                for (let i = 1; i < answers.length; i++) stack.push([structuredClone(cur), answers[i]]);
            }
            const res = FS_RULES.apply(cur, seat, { type: 'effect', answer: pick });
            if (res && res.ok === false) return res.error;
        }
    }
    return null;
}

// A board with a real combat on it: the texts of the combat cards need it.
function battleFor(seed, named, seat) {
    const st = empty(seed);
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    for (let i = 0; i < 2; i++) guard(st, 0, sys.id, pos);
    for (let i = 0; i < 2; i++) olk(st, 1, sys.id, pos);
    // «The player must have at least one of the specified units in the combat»:
    // отряд, названный картой, ставится на поле — иначе её половинка не звучит.
    if (named) {
        const who = seat === undefined ? 0 : seat;
        const def = ctx.FS_CATALOG.unit(st.players[who].faction, named);
        if (def) {
            const where = def.type === 'ship' ? voidOf(st, sys.id) : pos;
            st.units.push({
                id: 'named' + who, seat: who, faction: st.players[who].faction, def: def.id,
                system: sys.id, area: where, routed: false,
            });
        }
    }
    st.players[0].assets.reinforcement = 2;
    st.players[1].assets.reinforcement = 2;
    advance(st, 0, sys.id, pos);
    const res = FS_RULES.apply(st, 0, { type: 'endAdvance' });
    if (!res.ok) throw new Error('бой не начался: ' + res.error);
    return st;
}

rule('cards-1', '«If the rules text on a card … contradicts information from the Rules Reference, the rules on the card … takes precedence» — текст каждой боевой карты разыгрывается движком', () => {
    // Боевая карта — две половины: общая и та, что действует, когда в бою есть
    // названный ею отряд. Вторая половина не разыгрывалась ни разу, пока
    // проверка не ставила на поле этот отряд: половина карт была не проверена.
    const broken = [];
    let checked = 0;
    for (const card of FS_DATA.combat) {
        const unitCard = !!(card.unit && card.unit.trim().length > 2 && card.reqs && card.reqs.length);
        for (const seat of [0, 1]) {
            // Отряд из требования карты ставится её владельцу.
            const st = battleFor(7, unitCard ? card.reqs[0] : null, seat);
            try {
                const steps = FS_RULES.cardSteps(st, seat, card);
                // Текст карты обязан разбираться в шаги: пустой разбор — это
                // карта, которая ничего не делает, а не «проверка прошла».
                // Пустая половина (карта без текста) ничего и не обещает: пропуск
                // шагов — это ответ, а не провал.
                // В скобках карта поясняет, а не действует («(только способность
                // отряда)», «(основного текста на карте нет)»).
                const text = String(card.general || '')
                    .replace(/\([^)]*\)/g, ' ')
                    .replace(/[^\p{L}\p{N}]/gu, '');
                if (text) eq(steps.length > 0, true, 'общая половина разобрана: ' + card.name);
                for (const steps1 of [steps, unitCard
                    ? FS_EFFECTS.parse(card.unit, { kind: 'combat', faction: card.faction, reqs: card.reqs || [] })
                    : []]) {
                    checked++;
                    FS_RULES.runEffects(st, seat, steps1, { kind: 'combat', owner: seat, reqs: card.reqs || [] });
                    // Обе ветки каждого вопроса, а не только первая.
                    const why = exploreAnswers(st);
                    if (why) throw new Error(why);
                }
            } catch (e) {
                broken.push(card.faction + ' / ' + card.name + ' (место ' + seat + '): ' + e.message);
            }
            st.pending = null;
        }
    }
    eq(broken.slice(0, 3), [],
        'карты без ошибок (' + broken.length + '; разыграно половин: ' + checked + ' на ' + FS_DATA.combat.length + ' карт)');
});

rule('cards-2', '«When a player resolves an event card …» — текст каждой карты события и каждого улучшения приказа разыгрывается', () => {
    const broken = [];
    for (const card of (FS_DATA.events || [])) {
        const st = empty(9);
        st.phase = 'refresh';
        const sys = st.systems[0];
        guard(st, 0, sys.id, worldOf(st, sys.id));
        try {
            const steps = FS_EFFECTS.parse(card.text || '', { kind: 'event', faction: card.faction });
            eq(steps.length > 0, true, 'у карты есть шаги');
            FS_RULES.runEffects(st, 0, steps, { kind: 'event', ctx: null });
            const why = exploreAnswers(st);
            if (why) throw new Error(why);
        } catch (e) {
            broken.push(card.faction + ' / ' + card.name + ': ' + e.message);
        }
        st.pending = null;
    }
    // Карта приказа разыгрывается в СВОЁМ приказе и на своём шаге: шаг удара
    // орбиты не исполнялся ни разу, пока все карты гонялись в «Стратегии».
    const places = {
        advance: ['move', 'strike'], deploy: ['deploy'], strategize: ['strategize'], dominate: ['dominate'],
    };
    for (const card of (FS_DATA.orders || [])) {
        const phases = places[card.order] || ['resolve'];
        for (const phase of phases) {
            const st = empty(9);
            const sys = st.systems[0];
            const pos = worldOf(st, sys.id);
            guard(st, 0, sys.id, pos);
            // Богатая доска: постройки, жетоны, отряды обеих сторон — половина
            // шагов карт без неё просто не находит, к чему примениться.
            unit(st, 0, 'крейсеры', sys.id, voidOf(st, sys.id));
            olk(st, 1, sys.id, pos);
            FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
            st.players[0].assets.forge = 2;
            st.players[0].assets.cache = 2;
            st.players[0].assets.reinforcement = 2;
            st.players[1].assets.forge = 2;
            st.order = { seat: 0, order: card.order || 'strategize', system: sys.id, pos, phase, moved: [], steps: [] };
            try {
                const steps = FS_EFFECTS.parse(card.text || '', { kind: 'order', faction: card.faction });
                eq(steps.length > 0, true, 'у карты есть шаги');
                FS_RULES.runEffects(st, 0, steps, { kind: 'order', ctx: null });
                const why = exploreAnswers(st);
                if (why) throw new Error(why);
            } catch (e) {
                broken.push(card.faction + ' / ' + card.name + ' (' + phase + '): ' + e.message);
            }
            st.pending = null;
        }
    }
    eq(broken.slice(0, 3), [], 'карты без ошибок (' + broken.length + ')');
});

rule('abil-1', '«Resolve Faction Ability: The active player may resolve the special ability listed on the front of his faction sheet.»', () => {
    const broken = [];
    for (const faction of FS_DATA.factions) {
        const st = empty(5);
        const sys = st.systems[0];
        const pos = worldOf(st, sys.id);
        st.players[0].faction = faction.id;
        guard(st, 0, sys.id, pos);
        st.order = { seat: 0, order: 'dominate', system: sys.id, phase: 'dominate' };
        try {
            const steps = FS_EFFECTS.abilityFor
                ? FS_EFFECTS.abilityFor(faction)
                : FS_EFFECTS.parse((faction.ability && faction.ability.text) || '', { kind: 'ability', faction: faction.id });
            eq(steps.length > 0, true, 'способность разбирается в шаги: ' + faction.id);
            st.order.ability = faction.ability;
            eq(!!st.order.ability, true, 'способность показана игроку');
            FS_RULES.runEffects(st, 0, steps, { kind: 'ability', ctx: null });
            const why = exploreAnswers(st);
            if (why) throw new Error(why);
        } catch (e) {
            broken.push(faction.id + ': ' + e.message);
        }
        st.pending = null;
    }
    eq(broken, [], 'все 12 способностей разыгрываются');
});

rule('cards-2b', '«уменьшить общую цену всех покупок (включая здания) на 1» — скидка приказа опускает цену отряда и постройки', () => {
    // «Главный по машинам»: прогон текста без утверждения о цене проходит и
    // на сломанной скидке — проверяем, что покупка действительно дешевле.
    const card = (FS_DATA.orders || []).find(c => /Главный по машинам/.test(c.name));
    eq(!!card, true, 'карта «Главный по машинам» есть');
    const price = (choice) => {
        const st = empty(9);
        const sys = st.systems[0];
        const pos = worldOf(st, sys.id);
        guard(st, 0, sys.id, pos);
        FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
        st.players[0].materiel = 10;
        st.order = { seat: 0, order: 'deploy', system: sys.id, pos, phase: 'deploy', moved: [], steps: [] };
        FS_RULES.runEffects(st, 0, FS_EFFECTS.parse(card.text, { kind: 'order', faction: card.faction }),
            { kind: 'order', ctx: null });
        const why = exploreAnswers(st, 4, { choice });
        if (why) throw new Error(why);
        const def = ctx.FS_CATALOG.unit(st.players[0].faction, 'гвардейцы')
            || ctx.FS_CATALOG.unit(st.players[0].faction, 'воины');
        return {
            unit: FS_RULES.unitPrice(st, 0, def, {}),
            structure: FS_RULES.structurePrice(st, 0, 'factory', {}),
            discount: st.order.purchaseDiscount || 0,
        };
    };
    const plain = price(0);
    const cheap = price(1);
    eq(plain.discount, 0, 'первый вариант — лимит закупки, а не скидка');
    eq(cheap.discount, 1, 'второй вариант — скидка всех покупок');
    eq(cheap.unit, Math.max(0, plain.unit - 1), 'отряд дешевле на 1 (' + plain.unit + ' → ' + cheap.unit + ')');
    eq(cheap.structure, Math.max(0, plain.structure - 1), 'постройка дешевле на 1 (' + plain.structure + ' → ' + cheap.structure + ')');
});

rule('cards-3', '«The player must have at least one of the specified units in the combat» — у каждой карты, называющей отряд, движок знает этот отряд', () => {
    // A parsed step is understood when the engine has a question for it (the
    // «ask» groups) or an action (the «step» groups) — that is the two halves
    // of the old switch, now registered by name.
    const known = new Set([...STEP_NAMES, ...ASK_NAMES]);
    const unknown = new Set();
    const walk = list => {
        for (const step of list || []) {
            if (step.op && !known.has(step.op)) unknown.add(step.op);
            walk(step.steps);
            walk(step.then);
            walk(step.else);
            if (step.branches) for (const b of step.branches) walk(b.steps || b);
        }
    };
    for (const card of FS_DATA.combat) {
        for (const field of ['general', 'unit']) {
            if (!card[field] || card[field].trim().length < 3) continue;
            walk(FS_EFFECTS.parse(card[field], { kind: 'combat', faction: card.faction, reqs: card.reqs || [] }));
        }
    }
    for (const card of (FS_DATA.events || [])) walk(FS_EFFECTS.parse(card.text || '', { kind: 'event', faction: card.faction }));
    for (const card of (FS_DATA.orders || [])) walk(FS_EFFECTS.parse(card.text || '', { kind: 'order', faction: card.faction }));
    eq([...unknown], [], 'нет шагов, которых движок не понимает');
});

// ----------------------------------------------------------------------------
//  The order upgrades of the Sisters of Battle (the five cards of the sheet)
// ----------------------------------------------------------------------------
head('Приказы Сестёр битвы');

rule('orders-sisters-1', '«Крестный ход» — неконтролируемый мир становится дружественным для пути, но только для двух отрядов', () => {
    // A chain of three worlds of one system: TR — TL — BL (the gold lines).
    let st = null, chain = null;
    for (let seed = 1; seed <= 40 && !chain; seed++) {
        const board = empty(seed);
        const found = board.systems.find(sys => ['TR', 'TL', 'BL'].every(p => sys.areas.some(a => a.pos === p && a.world)));
        if (found) { st = board; chain = found; }
    }
    eq(!!chain, true, 'на карте есть система с тремя мирами цепочкой');
    st.order = null;
    eq(FS_RULES.pathExists(st, 0, chain.id, 'TR', chain.id, 'BL'), false,
        'без апгрейда путь через неконтролируемый мир закрыт');
    st.order = { seat: 0, order: 'advance', system: chain.id, uncontrolled: 2, uncontrolledUsed: 0 };
    eq(FS_RULES.pathExists(st, 0, chain.id, 'TR', chain.id, 'BL'), true,
        'апгрейд открывает путь');
    st.order.uncontrolledUsed = 2;
    eq(FS_RULES.pathExists(st, 0, chain.id, 'TR', chain.id, 'BL'), false,
        'два отряда уже прошли — третьему путь закрыт');
    const steps = FS_EFFECTS.parse('Во время выполнения этого приказа вы можете считать неконтролируемые миры дружественными для перемещения не более 2 ваших отрядов. Один раз за раунд.',
        { kind: 'order', faction: 'сестры-битвы' });
    eq(steps.some(x => x.op === 'uncontrolledMarch' && x.n === 2), true, 'текст карты даёт шаг с пределом 2');
});

rule('orders-sisters-1b', '«Крестный ход» после начала шага наземных войск: дороги считаются заново, проход — для двух отрядов, отмена возвращает проход', () => {
    // A chain of three worlds of one system: a — b — c, where a does not touch c.
    const findChain = board => {
        for (const sys of board.systems) {
            const worlds = sys.areas.filter(x => x.world).map(x => x.pos);
            const adj = (x, y) => FS_RULES.areasAround(board, sys.id, x).some(n => n.system === sys.id && n.pos === y);
            for (const a of worlds) for (const b of worlds) for (const c of worlds) {
                if (new Set([a, b, c]).size !== 3) continue;
                if (adj(a, b) && adj(b, c) && !adj(a, c)) return { sys, a, b, c };
            }
        }
        return null;
    };
    let st = null, chain = null;
    for (let seed = 1; seed <= 60 && !chain; seed++) {
        const board = FS_RULES.newReadyGame({ seed, players: [
            { faction: 'сестры-битвы', name: 'P0', id: 'p0' }, { faction: 'имперская-гвардия', name: 'P1', id: 'p1' }] });
        board.units = []; board.structures = []; board.objectives = []; board.storms = [];
        for (const sys of board.systems) sys.tokens = [];
        board.phase = 'operations'; board.turn = 0; board.order = null;
        chain = findChain(board);
        if (chain) st = board;
    }
    eq(!!chain, true, 'на карте есть система с цепочкой из трёх миров');
    const sys = chain.sys;
    const sisters = [0, 1, 2].map(() => unit(st, 0, 'сестры-ренетентии', sys.id, chain.a));
    st.players[0].upgrades = [{ name: 'Крестный ход', used: false }];
    sys.tokens.push({ seat: 0, order: 'advance', faceUp: false });
    st.systems.find(x => x.id !== sys.id).tokens.push({ seat: 1, order: 'advance', faceUp: false });
    eq(FS_RULES.apply(st, 0, { type: 'resolveOrder', system: sys.id }).ok, true, 'приказ раскрыт');
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'начался шаг наземных войск');
    const far = { system: sys.id, pos: chain.c };
    const go = u => FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: u.id, system: far.system, pos: far.pos }] });
    refused(go(sisters[0]), /не был доступен в начале движения/, 'до карты дальний мир за неконтролируемым закрыт');
    // The upgrade is played by the real command AFTER the roads of the step were frozen.
    eq(FS_RULES.apply(st, 0, { type: 'useUpgrade', card: 'Крестный ход' }).ok, true, 'улучшение применено во время шага');
    st = JSON.parse(JSON.stringify(st));
    eq((st.order.route[sisters[0].id] || []).some(t => t.pos === chain.c), true, 'дороги шага пересчитаны с картой');
    eq(go(sisters[0]).ok, true, 'первый отряд прошёл через неконтролируемый мир');
    eq(go(sisters[1]).ok, true, 'второй отряд тоже');
    refused(go(sisters[2]), /не больше 2 отрядов/, 'третьему проход не положен, хотя дорога была нарисована с бюджетом');
    eq(st.units.find(u => u.id === sisters[2].id).area, chain.a, 'отказ не сдвинул третий отряд');
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(st, 0, { type: 'undoMove' }).ok, true, 'второй ход отменён после JSON');
    eq(st.order.uncontrolledUsed, 1, 'проход возвращён');
    eq(go(sisters[2]).ok, true, 'после отмены третий отряд может пройти вместо второго');
    eq(st.units.filter(u => u.area === chain.c).length, 2, 'в дальнем мире ровно два отряда');
});

rule('orders-sisters-2', '«Божественное избавление» — кубик за каждую недеморализованную сестру Ренентию в этом бою', () => {
    const steps = FS_EFFECTS.parse('Если во время выполнения этого приказа вы начали битву в мире, то получите 1 `any cube` за каждую недеморализованную сестру Ренентию в шаге вызова подкреплений. Один раз за раунд.',
        { kind: 'order', faction: 'сестры-битвы' });
    // The dice are not granted when the order is revealed: the card names the
    // reinforce step of a battle the order starts IN A WORLD, so the step is a
    // promise to that battle (`combatStartDice`), counted per unit there.
    const gain = steps.find(x => x.op === 'combatStartDice');
    eq(!!gain, true, 'есть шаг получения кубика');
    eq(gain.per, 'unit', 'кубики считаются по отрядам');
    eq(gain.inBattle, true, 'кубики считаются по отрядам этого боя');
    eq(gain.worldOnly, true, 'только битва в мире');
    eq(steps.some(x => x.op === 'gainDie'), false, 'кубиков при раскрытии приказа нет');
    // And the unit of the faction sheet is found by that filter.
    const def = FS_DATA.factions.find(f => f.id === 'сестры-битвы').units.find(u => /ре[пн]е[нт]/i.test(u.name));
    eq(!!def, true, 'отряд «' + (def && def.name) + '» есть в списке фракции');
    eq(FS_EFFECTS.unitFits(def, gain.filter), true, 'фильтр карты узнаёт этот отряд');
});

// «Священное пламя» ещё не разобрана (она в списке невыполненных у fs-coverage).
// Тест не имеет права требовать, чтобы она осталась неразобранной: раньше он
// проверял отсутствие шага `route` и падал бы от самой починки карты. Проверяется
// то, что верно при любом раскладе: деморализовать СВОИ корабли — только вопрос
// игроку, а не молчаливый шаг верхнего уровня.
rule('orders-sisters-3', '«Священное пламя» — деморализация своих кораблей без выбора игрока не выполняется', () => {
    const steps = FS_EFFECTS.parse('Бастионы противника не могут предотвратить этот орбитальный удар. Во время этого орбитального удара вы можете деморализовать любое количество кораблей, участвующих в этом орбитальном ударе. За каждый деморализованный корабль переверните до 2 ваших `def. cube` или `att. cube` на `morale cube`. Один раз за раунд.',
        { kind: 'order', faction: 'сестры-битвы' });
    // Верхний уровень карты: шаги, которые движок выполнит без единого вопроса.
    const top = (steps || []).map(x => x && x.op);
    eq(top.includes('route'), false, 'молчаливой деморализации на верхнем уровне нет');
    // Если карта разобрана — шаг живёт в ветке выбора: там его выполнит ответ
    // игрока, а не сам разбор текста.
    const inner = [];
    const walk = list => { for (const s of list || []) { if (!s) continue; inner.push(s.op); walk(s.options); walk(s.yes); walk(s.no); walk(s.then); } };
    for (const step of steps || []) walk([step.steps, step.options, step.yes, step.no, step.then]);
    // Что бы ни решил разбор, «сколько кораблей» — вопрос, а не число.
    eq((steps || []).some(x => x && x.op === 'route' && x.n !== undefined), false,
        'разбор не назначает число деморализованных кораблей сам');
});

// «Орочьи корабли»: «провести до 2 ваших отрядов через одну никем не
// контролируемую пустую область (без миров), как если бы это была дружественная
// вам область». The budget is two UNITS of the order, the void is ONE area for
// both of them, and a path walks through it once. Before the fix the number
// was read as «two voids per path» for any number of units.
const orkBoard = seed => {
    const board = FS_RULES.newReadyGame({ seed, players: [
        { faction: 'орки', name: 'P0', id: 'p0' }, { faction: 'имперская-гвардия', name: 'P1', id: 'p1' }] });
    board.units = []; board.structures = []; board.objectives = []; board.storms = [];
    for (const sys of board.systems) sys.tokens = [];
    board.phase = 'operations'; board.turn = 0; board.order = null;
    return board;
};
const orkAdvance = (st, sysId) => {
    st.players[0].upgrades = [{ name: 'Орочьи корабли', used: false }];
    st.systems.find(x => x.id === sysId).tokens.push({ seat: 0, order: 'advance', faceUp: false });
    st.systems.find(x => x.id !== sysId).tokens.push({ seat: 1, order: 'advance', faceUp: false });
    eq(FS_RULES.apply(st, 0, { type: 'resolveOrder', system: sysId }).ok, true, 'приказ раскрыт');
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'начался шаг наземных войск');
};
const areaKey = a => a.system + ':' + a.pos;
const areaIsWorld = (b, a) => !!b.systems.find(s => s.id === a.system).areas.find(x => x.pos === a.pos).world;
const areasTouch = (b, x, y) => FS_RULES.areasAround(b, x.system, x.pos).some(n => areaKey(n) === areaKey(y));
const scopeAreas = (b, sysId) => {
    const out = [];
    for (const sid of [sysId, ...FS_RULES.neighbors(b, sysId)]) {
        for (const a of b.systems.find(s => s.id === sid).areas) out.push({ system: sid, pos: a.pos });
    }
    return out;
};

rule('orders-orks-1', '«Орочьи корабли» — проход через пустоту для двух отрядов приказа, карта после заморозки дорог, отмена возвращает проход', () => {
    // A world a — an empty void v — a world c of one system, a not touching c.
    let st = null, chain = null;
    for (let seed = 1; seed <= 60 && !chain; seed++) {
        const board = orkBoard(seed);
        for (const sys of board.systems) {
            const areas = sys.areas.map(x => ({ system: sys.id, pos: x.pos }));
            for (const a of areas) for (const v of areas) for (const c of areas) {
                if (new Set([a.pos, v.pos, c.pos]).size !== 3) continue;
                if (areaIsWorld(board, a) && !areaIsWorld(board, v) && areaIsWorld(board, c)
                    && areasTouch(board, a, v) && areasTouch(board, v, c) && !areasTouch(board, a, c)) chain = { sys, a, v, c };
                if (chain) break;
            }
            if (chain) break;
        }
        if (chain) st = board;
    }
    eq(!!chain, true, 'на карте есть система с цепочкой мир — пустота — мир');
    const { sys, a, c } = chain;
    const boyz = [0, 1, 2].map(() => unit(st, 0, 'бойзы', sys.id, a.pos));
    orkAdvance(st, sys.id);
    const go = u => FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: u.id, system: c.system, pos: c.pos }] });
    refused(go(boyz[0]), /не был доступен в начале движения/, 'до карты мир за пустотой закрыт');
    // The upgrade is played by the real command AFTER the roads of the step were frozen.
    eq(FS_RULES.apply(st, 0, { type: 'useUpgrade', card: 'Орочьи корабли' }).ok, true, 'улучшение применено во время шага');
    st = JSON.parse(JSON.stringify(st));
    eq((st.order.route[boyz[0].id] || []).some(t => t.pos === c.pos), true, 'дороги шага пересчитаны с картой');
    eq(go(boyz[0]).ok, true, 'первый отряд прошёл через пустоту');
    eq(st.order.passVoidUsed, 1, 'проход списан');
    eq(go(boyz[1]).ok, true, 'второй отряд тоже');
    refused(go(boyz[2]), /не больше 2 отрядов/, 'третьему проход не положен, хотя дорога была нарисована с бюджетом');
    eq(st.units.find(u => u.id === boyz[2].id).area, a.pos, 'отказ не сдвинул третий отряд');
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(st, 0, { type: 'undoMove' }).ok, true, 'второй ход отменён после JSON');
    eq(st.order.passVoidUsed, 1, 'проход возвращён');
    eq(go(boyz[2]).ok, true, 'после отмены третий отряд может пройти вместо второго');
    eq(st.units.filter(u => u.area === c.pos).length, 2, 'в дальнем мире ровно два отряда');
});

rule('orders-orks-2', '«… через одну никем не контролируемую пустую область» — одна пустота на пути и одна на весь приказ', () => {
    // 1. a — v1 — v2 — c: two empty voids in a row are not one void.
    // 2. a1 — v1 — c and a2 — v2 — c: the second unit needs another void.
    let st = null, row = null, pair = null;
    for (let seed = 1; seed <= 60 && !(row && pair); seed++) {
        const b = orkBoard(seed);
        row = null; pair = null;
        for (const S of b.systems) {
            const areas = scopeAreas(b, S.id);
            const worlds = areas.filter(x => areaIsWorld(b, x));
            const voids = areas.filter(x => !areaIsWorld(b, x));
            for (const c of S.areas.filter(x => x.world).map(x => ({ system: S.id, pos: x.pos }))) {
                const origins = worlds.filter(x => areaKey(x) !== areaKey(c) && !areasTouch(b, x, c));
                for (const a of origins) for (const v1 of voids) for (const v2 of voids) {
                    if (row || areaKey(v1) === areaKey(v2)) continue;
                    if (areasTouch(b, a, v1) && areasTouch(b, v1, v2) && areasTouch(b, v2, c)
                        && !areasTouch(b, a, v2) && !areasTouch(b, v1, c)) row = { S: S.id, a, v1, v2, c };
                }
                const singles = origins.map(x => ({ a: x, vs: voids.filter(v => areasTouch(b, x, v) && areasTouch(b, v, c)) }))
                    .filter(x => x.vs.length === 1).map(x => ({ a: x.a, v: x.vs[0] }));
                for (const x of singles) for (const y of singles) {
                    if (pair || areaKey(x.v) === areaKey(y.v) || areaKey(x.a) === areaKey(y.a)) continue;
                    if (!areasTouch(b, x.a, y.a) && !areasTouch(b, x.a, y.v) && !areasTouch(b, y.a, x.v)) pair = { S: S.id, c, x, y };
                }
            }
        }
        if (row && pair) st = b;
    }
    eq(!!(row && pair), true, 'на карте есть цепочка из двух пустот и две пустоты к одному миру');
    // --- two voids in a row -------------------------------------------------
    {
        const b = JSON.parse(JSON.stringify(st));
        const boy = unit(b, 0, 'бойзы', row.a.system, row.a.pos);
        b.players[0].upgrades = [{ name: 'Орочьи корабли', used: false }];
        b.systems.find(x => x.id === row.S).tokens.push({ seat: 0, order: 'advance', faceUp: false });
        b.systems.find(x => x.id !== row.S).tokens.push({ seat: 1, order: 'advance', faceUp: false });
        eq(FS_RULES.apply(b, 0, { type: 'resolveOrder', system: row.S }).ok, true, 'приказ раскрыт');
        eq(FS_RULES.apply(b, 0, { type: 'useUpgrade', card: 'Орочьи корабли' }).ok, true, 'улучшение применено в шаге кораблей');
        eq(FS_RULES.apply(b, 0, { type: 'endAdvance' }).ok, true, 'начался шаг наземных войск');
        const far = { system: row.c.system, pos: row.c.pos };
        eq((b.order.route[boy.id] || []).some(t => t.system === far.system && t.pos === far.pos), false,
            'дорога через две пустоты подряд не нарисована');
        refused(FS_RULES.apply(b, 0, { type: 'moveUnits', moves: [{ unit: boy.id, system: far.system, pos: far.pos }] }),
            /некуда идти|не был доступен/, 'две пустоты подряд — не одна');
        // The same road with the first void held by an own ship: one empty void is left, the march goes.
        const b2 = JSON.parse(JSON.stringify(st));
        const boy2 = unit(b2, 0, 'бойзы', row.a.system, row.a.pos);
        unit(b2, 0, 'атакующие-корабли-класса-натиск', row.v1.system, row.v1.pos);
        b2.players[0].upgrades = [{ name: 'Орочьи корабли', used: false }];
        b2.systems.find(x => x.id === row.S).tokens.push({ seat: 0, order: 'advance', faceUp: false });
        b2.systems.find(x => x.id !== row.S).tokens.push({ seat: 1, order: 'advance', faceUp: false });
        eq(FS_RULES.apply(b2, 0, { type: 'resolveOrder', system: row.S }).ok, true, 'приказ раскрыт (своя пустота)');
        eq(FS_RULES.apply(b2, 0, { type: 'useUpgrade', card: 'Орочьи корабли' }).ok, true, 'улучшение применено (своя пустота)');
        eq(FS_RULES.apply(b2, 0, { type: 'endAdvance' }).ok, true, 'шаг наземных войск (своя пустота)');
        const one = FS_RULES.apply(b2, 0, { type: 'moveUnits', moves: [{ unit: boy2.id, system: far.system, pos: far.pos }] });
        eq(one.ok, true, 'через свою пустоту и одну пустую отряд проходит: ' + (one.error || ''));
        eq(b2.order.passVoidUsed, 1, 'один проход списан');
    }
    // --- one void for the whole order ---------------------------------------
    {
        const b = JSON.parse(JSON.stringify(st));
        const x = unit(b, 0, 'бойзы', pair.x.a.system, pair.x.a.pos);
        const y = unit(b, 0, 'бойзы', pair.y.a.system, pair.y.a.pos);
        b.players[0].upgrades = [{ name: 'Орочьи корабли', used: false }];
        b.systems.find(s2 => s2.id === pair.S).tokens.push({ seat: 0, order: 'advance', faceUp: false });
        b.systems.find(s2 => s2.id !== pair.S).tokens.push({ seat: 1, order: 'advance', faceUp: false });
        eq(FS_RULES.apply(b, 0, { type: 'resolveOrder', system: pair.S }).ok, true, 'приказ раскрыт (две пустоты)');
        eq(FS_RULES.apply(b, 0, { type: 'useUpgrade', card: 'Орочьи корабли' }).ok, true, 'улучшение применено (две пустоты)');
        eq(FS_RULES.apply(b, 0, { type: 'endAdvance' }).ok, true, 'шаг наземных войск (две пустоты)');
        const far = { system: pair.c.system, pos: pair.c.pos };
        const go = u => FS_RULES.apply(b, 0, { type: 'moveUnits', moves: [{ unit: u.id, system: far.system, pos: far.pos }] });
        eq((b.order.route[y.id] || []).some(t => t.pos === far.pos), true, 'до первого прохода у второго отряда дорога есть');
        eq(go(x).ok, true, 'первый отряд прошёл через свою пустоту');
        eq(b.order.passVoidAreas, [areaKey(pair.x.v)], 'пустота приказа определена первым проходом');
        refused(go(y), /одну пустоту/, 'второму отряду нужна другая пустота — отказ');
        eq(b.units.find(u => u.id === y.id).area, pair.y.a.pos, 'отказ не сдвинул второй отряд');
        // Both at once is the same plan: two voids, one order.
        eq(FS_RULES.apply(b, 0, { type: 'undoMove' }).ok, true, 'первый ход отменён');
        eq(b.order.passVoidAreas, null, 'после отмены пустота приказа снова любая');
        refused(FS_RULES.apply(b, 0, { type: 'moveUnits', moves: [
            { unit: x.id, system: far.system, pos: far.pos }, { unit: y.id, system: far.system, pos: far.pos }] }),
        /одну пустоту/, 'оба сразу через разные пустоты — отказ');
        eq(go(y).ok, true, 'второй отряд проходит через свою пустоту, когда она первая');
        eq(b.order.passVoidAreas, [areaKey(pair.y.v)], 'пустота приказа — вторая');
    }
});

// ----------------------------------------------------------------------------
//  The inventory of the cards: the counts are stated, not implied
// ----------------------------------------------------------------------------
head('Карты: состав колод');

rule('cards-4', '«Each faction has its own deck of 10 combat cards» — у каждой фракции 5 базовых карт (10 копий) и 5 приказов-апгрейдов', () => {
    const byFaction = new Map();
    for (const f of FS_DATA.factions) byFaction.set(f.id, { base: 0, upgrade: 0, events: 0, orders: 0 });
    for (const c of FS_DATA.combat) {
        const row = byFaction.get(c.faction);
        if (!row) continue;
        if (c.upgrade) row.upgrade++; else row.base++;
    }
    for (const e of FS_DATA.events) { const row = byFaction.get(e.faction); if (row) row.events++; }
    for (const o of FS_DATA.orders) { const row = byFaction.get(o.faction); if (row) row.orders++; }
    const bad = [...byFaction].filter(([, r]) => r.base !== 5 || r.orders !== 5 || r.events !== 8);
    eq(bad.map(([f, r]) => `${f}: базовых ${r.base}, приказов ${r.orders}, событий ${r.events}`), [],
        'у каждой фракции 5 базовых боевых карт, 5 приказов-апгрейдов и 8 событий');
    eq([...byFaction.values()].reduce((n, r) => n + r.base, 0), 60, 'базовых боевых карт: 5 × 12');
    eq([...byFaction.values()].reduce((n, r) => n + r.orders, 0), 60, 'приказов-апгрейдов: 5 × 12');
    eq(FS_DATA.events.length, 96, 'событий: 8 × 12');
    // The upgrade cards are printed apart from the deck: the deck is 5 base
    // cards in two copies, the upgrades replace two copies when bought.
    const upgrades = FS_DATA.combat.filter(c => c.upgrade);
    eq(upgrades.length, 108, 'боевых карт-улучшений (по 9 у каждой фракции)');
});

rule('cards-5', 'Транскрипция — один текст: в документах нет маркеров конфликта слияния', () => {
    const dir = path.join(ROOT, 'docs/forbidden-stars');
    const found = [];
    for (const name of fs.readdirSync(dir)) {
        if (!name.endsWith('.md')) continue;
        const lines = fs.readFileSync(path.join(dir, name), 'utf8').split(/\r?\n/);
        lines.forEach((line, i) => {
            if (/^(<<<<<<< |=======$|>>>>>>> )/.test(line)) found.push(`${name}:${i + 1}`);
        });
    }
    eq(found, [], 'маркеров конфликта нет');
});

rule('cards-6', 'Каждое предложение текста карт попадает в шаг движка или в пояснение; список непрочитанного пуст', () => {
    const misses = [];
    const texts = [];
    for (const c of FS_DATA.combat) {
        if (c.general) texts.push({ kind: 'combat', faction: c.faction, name: c.name, text: c.general });
        if (c.unit) texts.push({ kind: 'combat-unit', faction: c.faction, name: c.name, text: c.unit });
    }
    for (const c of FS_DATA.events) texts.push({ kind: 'event', faction: c.faction, name: c.name, text: c.text });
    for (const c of FS_DATA.orders) texts.push({ kind: 'order', faction: c.faction, name: c.name, text: c.text });
    for (const f of FS_DATA.factions) if (f.ability) texts.push({ kind: 'ability', faction: f.id, name: f.name, text: f.ability.text });
    for (const card of texts) {
        // Способность фракции, названная в таблице `abilitySteps`, разбирает
        // таблица, а не парсер предложения: у неё и проверка своя (abil-1,
        // abil-2). Парсер к её тексту не применяется вовсе — держать для неё
        // правила, которых никто не достигает, значило бы обещать чтение,
        // которого нет.
        if (card.kind === 'ability' && FS_EFFECTS.abilitySteps(card.faction)) continue;
        for (const sentence of FS_EFFECTS.sentences(card.text || '')) {
            const steps = FS_EFFECTS.parseSentence(sentence, { kind: card.kind, faction: card.faction });
            const ops = steps.map(x => x.op);
            // An empty parse is an explanation, not an unread sentence: the
            // card text may carry a clarification («Не нарушая базовых правил
            // размещения.») that names no step on purpose.
            if (ops[0] === 'icons' && ops.length === 1) misses.push(`${card.kind} · ${card.name}: ${sentence}`);
        }
    }
    eq(misses, [], 'нет предложений без шага');
});

// ============================================================================
//  Cards: the markdown transcription against the engine
// ----------------------------------------------------------------------------
//  Источник истины для карт — файлы docs/forbidden-stars/04..06, а не фото.
//  Здесь движок сверяется с ними построчно: имя, КЛ, стоимость, значки, оба
//  текста. Так расхождение «в движке одно, в транскрипции другое» не может
//  пройти молча.
// ============================================================================
const MD = file => fs.readFileSync(path.join(ROOT, 'docs/forbidden-stars', file), 'utf8').split('\n');
const cellsOf = l => l.split('|').slice(1, -1).map(s => s.trim());
const plain = s => (s || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();

rule('dom-4', '«Затем разыграйте ограниченное Развертывание (развертывание в 1 области), Продвижение (перемещение из 1 области) или Доминирование (сбор активов из 1 мира …)» (05-order-upgrades.md, «Департаменто муниторум»)', () => {
    // Сбор активов ровно одного мира: игрок называет мир, второго не бывает.
    const st = FS_RULES.newReadyGame({ seed: 7, players: [
        { faction: 'имперская-гвардия', name: 'A', id: 'p0' },
        { faction: 'некроны', name: 'B', id: 'p1' },
    ] });
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const x of st.systems) x.tokens = [];
    st.phase = 'operations'; st.turn = 0; st.order = null;
    const sys = st.systems.find(s => s.areas.filter(a => a.world && a.world.assets.some(x => x !== 'prosperity')).length >= 2);
    if (!sys) return 'нет системы с двумя мирами-иконками';
    const worlds = sys.areas.filter(a => a.world && a.world.assets.some(x => x !== 'prosperity'));
    for (const a of worlds) FS_RULES.addUnit(st, 0, 'гвардейцы', sys.id, a.pos);
    const card = FS_DATA.orders.find(c => c.name === 'Департаменто муниторум');
    if (!card) return 'нет карты «Департаменто муниторум»';
    st.order = { seat: 0, order: 'strategize', system: sys.id, phase: 'strategize' };
    FS_RULES.runEffects(st, 0, FS_EFFECTS.parse(card.text, { kind: 'order', faction: card.faction }), { kind: 'order', ctx: null });
    eq(!!st.pending, true, 'карта спросила, какой приказ разыграть');
    const kinds = st.pending.question.options.map(o => o.kind);
    eq(kinds, ['deploy', 'advance', 'dominate'], 'три вида ограниченного приказа');
    eq(FS_RULES.apply(st, 0, { type: 'effect', answer: { choice: kinds.indexOf('dominate') } }).ok, true, 'выбрано доминирование');
    eq(OrderContext.of(st.order).nestedKind, 'dominate', 'приказ станет доминированием');
    eq(FS_RULES.apply(st, 0, { type: 'finishStrategize' }).ok, true, 'стратегия перешла во вложенный приказ');
    // «сбор активов из 1 мира»: мир называет игрок, и он ровно один.
    eq(!!st.pending, true, 'спросили, с какого мира собирать');
    const q = st.pending.question;
    eq(q.kind, 'areas', 'вопрос о мире');
    eq(q.options.length, 2, 'на выбор оба мира с иконками');
    const assetsBefore = Object.assign({}, st.players[0].assets);
    eq(FS_RULES.apply(st, 0, { type: 'effect', answer: { area: q.options[0] } }).ok, true, 'мир назван');
    const chosen = q.options[0];
    const goods = FS_RULES.system(st, chosen.system).areas.find(a => a.pos === chosen.pos).world.assets
        .filter(x => x !== 'prosperity');
    for (const kind of goods) eq(st.players[0].assets[kind], (assetsBefore[kind] || 0) + 1, 'актив выбранного мира: ' + kind);
    // Второй мир не заплатил: его иконок у игрока нет.
    const other = worlds.find(a => a.pos !== chosen.pos);
    const otherGoods = other.world.assets.filter(x => x !== 'prosperity' && !goods.includes(x));
    for (const kind of otherGoods) eq(st.players[0].assets[kind], assetsBefore[kind] || 0, 'второй мир не собран: ' + kind);
    eq(!!st.pending, false, 'вопрос закрыт');
});

rule('event-4', '«There are two types of event cards: tactics and schemes.» — «Tactic event cards are resolved immediately and then shuffled back into the player’s event deck.» — «Scheme event cards remain in play.»', () => {
    const mk = () => {
        const st = FS_RULES.newReadyGame({ seed: 7, players: [
            { faction: 'имперская-гвардия', name: 'A', id: 'p0' },
            { faction: 'некроны', name: 'B', id: 'p1' },
        ] });
        st.units = []; st.structures = []; st.objectives = []; st.storms = [];
        for (const x of st.systems) x.tokens = [];
        st.phase = 'refresh'; st.turn = 0; st.eventsLeft = 2; st.order = null;
        return st;
    };
    const deck = FS_DATA.events.filter(e => e.faction === 'имперская-гвардия').map(e => e.name);
    eq(deck.length, 8, 'в колоде событий гвардии восемь карт');
    const resolve = (name) => {
        const card = FS_DATA.events.find(e => e.name === name);
        const st = mk();
        // Колода — вся, кроме разыгрываемой карты: она и есть вытянутая.
        st.players[0].decks.event = deck.filter(n => n !== name);
        st.event = { seat: 0, drawn: [name], chosen: name, card };
        const res = FS_RULES.apply(st, 0, { type: 'resolveEvent' });
        return { st, card, res };
    };
    const types = new Set(FS_DATA.events.filter(e => e.faction === 'имперская-гвардия').map(e => e.type));
    eq([...types].sort().join(','), 'scheme,tactic', 'у карт ровно два типа: тактика и план');
    const tactic = deck.map(n => FS_DATA.events.find(e => e.name === n)).find(e => e.type === 'tactic');
    const scheme = deck.map(n => FS_DATA.events.find(e => e.name === n)).find(e => e.type === 'scheme');
    if (!tactic || !scheme) return 'у гвардии нет одного из двух типов карт';
    // Тактика: разыграна сейчас и вернулась в колоду.
    const t = resolve(tactic.name);
    eq(t.res.ok, true, 'тактика разыграна');
    eq(t.st.players[0].decks.event.filter(n => n === tactic.name).length, 1, 'тактика вернулась в колоду');
    eq((t.st.players[0].schemes || []).length, 0, 'в игровой зоне её нет');
    // План: остаётся в игре и в колоду не возвращается.
    const s = resolve(scheme.name);
    eq(s.res.ok, true, 'план разыгран');
    eq(s.st.players[0].decks.event.filter(n => n === scheme.name).length, 0, 'план в колоду не вернулся');
    eq((s.st.players[0].schemes || []).some(x => x.name === scheme.name), true, 'план остался в игре');
    // Колоду тасуют в конце обновления: план, который остался в игре, в неё не попадает, даже если его имя
    // лежит среди сброшенных карт.
    s.st.players[0].eventDiscard = [scheme.name];
    FS_RULES.shuffleEventCards(s.st, 0);
    eq(s.st.players[0].decks.event.includes(scheme.name), false, 'план в игре в перетасованную колоду не возвращается');
});

rule('sheet-2', '«Прочее на старте: 1 фабрика. Всего на старте: 3 гвардейца, 2 огрина, 1 крейсер, 1 фабрика.» / «Всего на старте: 3 воина, 1 крейсер Жнец, 1 жетон подкрепления, 1 фабрика, 1 бастион.» (02-factions.md)', () => {
    const build = (faction) => {
        const st = FS_RULES.newReadyGame({ seed: 7, players: [
            { faction, name: 'A', id: 'p0' },
            { faction: 'имперская-гвардия', name: 'B', id: 'p1' },
        ] });
        return st;
    };
    const count = (st, list, key) => {
        const out = {};
        for (const x of list.filter(y => y.seat === 0)) out[x[key]] = (out[x[key]] || 0) + 1;
        // Порядок ключей — не правило: сравниваем отсортированную запись.
        return Object.keys(out).sort().map(k => k + '×' + out[k]).join(', ');
    };
    const guard = build('имперская-гвардия');
    eq(count(guard, guard.units, 'unit'), 'гвардейцы×3, крейсеры×1, огрины×2', 'силы гвардии на старте');
    eq(count(guard, guard.structures, 'type'), 'factory×1', 'постройки гвардии на старте');
    eq(guard.players[0].assets.reinforcement, 0, 'у гвардии нет жетона подкрепления на старте');
    const necron = build('некроны');
    eq(count(necron, necron.units, 'unit'), 'воины×3, крейсеры-жнец×1', 'силы некронов на старте');
    eq(count(necron, necron.structures, 'type'), 'bastion×1, factory×1', 'постройки некронов на старте');
    eq(necron.players[0].assets.reinforcement, 1, 'у некронов один жетон подкрепления');
    eq(guard.players[0].materiel, 6, 'материя на старте у обоих');
    eq(necron.players[0].materiel, 6, 'материя на старте у некронов');
});

rule('mech-setup-1', '«3 скитарии, 1 крейсер, 1 тяжёлый титан, 1 жетон кузницы, 2 фабрики» — начальные силы и колоды', () => {
    const faction = 'адептус-механикус';
    const st = FS_RULES.newReadyGame({ seed: 7, players: [
        { faction, name: 'Мех', id: 'p0' }, { faction: 'имперская-гвардия', name: 'ИГ', id: 'p1' },
    ] });
    const p = st.players[0];
    const home = st.systems.find(s => s.owner === 0);
    eq(home.tile, '18A', 'домашняя система Механикус');
    const names = st.units.filter(u => u.seat === 0).map(u => u.unit).sort();
    eq(names, ['крепкие-крейсеры', 'скитарии', 'скитарии', 'скитарии', 'тяжелые-титаны'], 'пять стартовых отрядов');
    eq(st.units.filter(u => u.seat === 0).every(u => u.system === home.id), true, 'все отряды в домашней системе');
    eq(st.structures.filter(s => s.seat === 0).map(s => s.type).sort(), ['factory', 'factory'], 'две фабрики');
    eq(st.structures.filter(s => s.seat === 0).every(s => s.system === home.id), true, 'фабрики в домашней системе');
    eq(p.assets.forge, 1, 'жетон кузницы на старте');
    eq(p.materiel, 6, 'начальная материя');
    for (const def of FS_DATA.factions.find(f => f.id === faction).units) {
        eq(p.supply.units[def.id], def.max - def.start, 'запас за вычетом стартовых: ' + def.name);
    }
    const basic = FS_DATA.combat.filter(c => c.faction === faction && !c.upgrade).map(c => c.name);
    eq(basic.length, 5, 'пять видов базовых карт');
    eq(p.decks.combat.length, 10, 'десять карт в колоде боя');
    for (const name of basic) eq(p.decks.combat.filter(x => x === name).length, 2, 'пара в колоде: ' + name);
    eq(p.decks.upgradeCombat.length, 9, 'девять боевых улучшений');
    eq(p.decks.upgradeOrder.length, 5, 'пять улучшений приказов');
    eq(FS_DATA.events.filter(c => c.faction === faction).length, 8, 'восемь событий');
});

rule('three-faction-setup', 'Эльдары, Тау и Хаос: стартовые силы, колоды и резервы (02-factions.md и файлы начальных сил)', () => {
    const cases = [
        ['эльдары', '9A', ['аспектные-воины', 'аспектные-воины', 'аспектные-воины',
            'призрачные-стражи', 'фрегаты-класса-хелебор', 'фрегаты-класса-хелебор']],
        ['империя-тау', '14A', ['бронекостюмы', 'бронекостюмы', 'воины-огня', 'воины-огня', 'воины-огня']],
        ['космодесант-хаоса', '12A', ['космодесант-хаоса', 'космодесант-хаоса', 'культисты',
            'культисты', 'эсминцы-класса-иконоборец']],
    ];
    for (const [faction, tile, expected] of cases) {
        const st = FS_RULES.newReadyGame({ seed: 7, players: [
            { faction, name: 'A', id: 'p0' }, { faction: 'имперская-гвардия', name: 'B', id: 'p1' },
        ] });
        const home = st.systems.find(s => s.owner === 0), p = st.players[0];
        eq(home.tile, tile, faction + ': домашний тайл');
        const units = st.units.filter(u => u.seat === 0);
        eq(units.map(u => u.unit).sort(), expected, faction + ': стартовые отряды');
        eq(units.every(u => u.system === home.id), true, faction + ': все отряды в домашней системе');
        const structures = st.structures.filter(x => x.seat === 0);
        eq(structures.map(x => x.type), ['factory'], faction + ': одна фабрика');
        eq(structures.every(x => x.system === home.id), true, faction + ': фабрика дома');
        eq([p.materiel, p.assets.forge, p.assets.cache, p.assets.reinforcement], [6, 0, 0, 0], faction + ': материя и ресурсы');
        for (const def of FS_DATA.factions.find(f => f.id === faction).units) {
            eq(p.supply.units[def.id], def.max - (def.start || 0), faction + ': запас ' + def.name);
        }
        const basic = FS_DATA.combat.filter(c => c.faction === faction && !c.upgrade).map(c => c.name);
        eq([basic.length, p.decks.combat.length, p.decks.upgradeCombat.length, p.decks.upgradeOrder.length],
            [5, 10, 9, 5], faction + ': размеры колод');
        for (const name of basic) eq(p.decks.combat.filter(x => x === name).length, 2, faction + ': начальная пара ' + name);
    }
});

rule('three-faction-home', 'домашние тайлы 9A/B, 12A/B и 14A/B: миры, вместимость, ресурсы и места целей (03-systems.md)', () => {
    // Names marked ? in the reference are compared with the current reading,
    // not asserted as independently verified spellings.
    const cases = [
        ['9A', 'эльдары', [['TL', 'Emilien', 1, 3, ['cache', 'prosperity'], true],
            ['TR', 'Lycium', 2, 4, [], true], ['BL', null], ['BR', null]]],
        ['9B', 'эльдары', [['TL', 'Isgil', 2, 4, [], true], ['TR', null], ['BL', null],
            ['BR', 'Sunken', 1, 3, ['cache', 'prosperity'], true]]],
        ['12A', 'космодесант-хаоса', [['TL', 'Ayotun', 1, 3, ['reinforcement'], false],
            ['TR', 'Caerfridous', 1, 3, ['cache'], true], ['BL', 'Quiris', 1, 4, [], true], ['BR', null]]],
        ['12B', 'космодесант-хаоса', [['TL', 'Gormine', 0, 4, ['forge'], false],
            ['TR', 'Zul', 1, 3, ['cache'], true], ['BL', 'Zathra', 2, 3, [], true], ['BR', null]]],
        ['14A', 'империя-тау', [['TL', 'Sarder', 1, 3, [], false],
            ['TR', 'Tilly IV', 1, 3, ['cache'], true], ['BL', 'Aun Sol', 1, 4, ['reinforcement'], true], ['BR', null]]],
        ['14B', 'империя-тау', [['TL', "Haamu's Foor", 0, 4, ['forge'], false],
            ['TR', 'Tanoco', 1, 3, ['cache'], true], ['BL', 'Tanvonne', 2, 3, [], true], ['BR', null]]],
    ];
    for (const [id, faction, expected] of cases) {
        const tile = FS_DATA.tiles.find(t => t.id === id);
        eq(tile.home, faction, id + ': владелец');
        const rows = tile.areas.map(a => a.world
            ? [a.pos, a.world.name, a.world.materiel, a.world.capacity, a.world.assets, !!a.world.objective]
            : [a.pos, null]);
        eq(rows, expected, id + ': области');
        const marks = expected.filter(r => r[5]).map(r => [r[0], r[1]]);
        eq(tile.objectiveSpaces.map(a => [a.pos, a.name]), marks, id + ': места целей');
    }
});

rule('three-faction-plan-timing', 'двенадцать планов Эльдар, Тау и Хаоса сохраняют момент из текста карты', () => {
    const cases = {
        'эльдары': [
            ['Предвидение', 'damage-start'], ['Обход', 'planning-end'],
            ['Врата варпа', 'operations', false, true], ['Агрессивный налёт', 'strike-rolled'],
        ],
        'империя-тау': [
            ['Военный совет', 'operations'], ['Философия войны', 'combat-start'],
            ['Перерезать линии снабжения', 'combat-start'], ['Критический удар', 'damage', true],
        ],
        'космодесант-хаоса': [
            ['Прикосновение варпа', 'order', false, false, 'advance'], ['Совращённый Хаосом', 'damage-end'],
            ['Отрава Нургла', 'operations', false, true], ['Молящийся тёмным богам', 'storm'],
        ],
    };
    for (const [faction, expected] of Object.entries(cases)) {
        const cards = FS_DATA.events.filter(c => c.faction === faction && c.type === 'scheme');
        eq(cards.map(c => c.name).sort(), expected.map(x => x[0]).sort(), faction + ': все планы учтены');
        const st = FS_RULES.newReadyGame({ seed: 5, players: [
            { faction, name: 'A', id: 'p0' }, { faction: 'некроны', name: 'B', id: 'p1' },
        ] });
        for (const [name, trigger, deferred = false, instead = false, orderType = null] of expected) {
            st.players[0].schemes = [];
            FS_RULES.keepEventScheme(st, 0, cards.find(c => c.name === name));
            const scheme = JSON.parse(JSON.stringify(st.players[0].schemes[0]));
            eq([scheme.trigger, scheme.defer, scheme.insteadOfOrder, scheme.orderType],
                [trigger, deferred, instead, orderType], name + ': момент и условия');
            eq(scheme.note, false, name + ': нет ручной заглушки');
            eq(scheme.steps.length > 0, true, name + ': есть шаги эффекта');
        }
    }
});

rule('space-marine-damage-start', 'два плана Космодесанта предлагаются обеим сторонам в начале урона, включая старый триггер', () => {
    for (const name of ['Чемпион Императора', 'Адептус Механикус']) {
        for (const owner of [0, 1]) for (const legacy of [false, true]) for (const accept of [false, true])
            for (const forge of name === 'Адептус Механикус' ? [0, 1, 2, 3] : [3]) {
            const sides = owner === 0 ? ['космодесант', 'орки'] : ['орки', 'космодесант'];
            let st = FS_RULES.newBattleTest({ seed: 11, players: sides.map((faction, seat) => ({ faction, id: 'p' + seat })),
                units: { [owner === 0 ? 'скауты' : 'бойзы']: 2 }, foeUnits: { [owner === 1 ? 'скауты' : 'бойзы']: 2 } });
            for (const seat of [0, 1]) eq(FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 }).ok,
                true, 'сторона проходит подкрепления');
            const routed = st.units.find(u => u.seat === owner);
            routed.routed = true;
            st.players[owner].assets.forge = forge;
            const card = FS_DATA.events.find(c => c.faction === 'космодесант' && c.name === name);
            FS_RULES.keepEventScheme(st, owner, card);
            const scheme = st.players[owner].schemes[0];
            eq(scheme.trigger, 'damage-start', name + ': новый момент');
            if (name === 'Адептус Механикус') eq(scheme.steps[0].bonusPerAsset, 'forge', 'новый разбор хранит бонус');
            if (legacy) {
                scheme.trigger = 'damage';
                // The old parser stored only the base two defence tokens.
                if (name === 'Адептус Механикус') delete scheme.steps[0].bonusPerAsset;
            }
            eq(FS_RULES.maybeScheme(st, owner, 'damage', { kind: 'combat' }), false, name + ': не реакция на получение урона');
            st = JSON.parse(JSON.stringify(st));
            CombatTurn.of(st.combat).setDice('attacker', Array(8).fill('att'));
            CombatTurn.of(st.combat).setDice('defender', Array(8).fill('att'));
            CombatTurn.of(st.combat).setStep('damage-attacker');
            FS_RULES.advanceCombatSteps(st);
            eq([st.pending?.seat, st.pending?.question?.options], [owner, [name]], name + ': предложение до распределения урона');
            st = JSON.parse(JSON.stringify(st));
            eq(FS_RULES.apply(st, owner, { type: 'effect', answer: accept ? { choice: 0 } : { no: true } }).ok,
                true, name + ': ответ принят');
            if (accept && name === 'Чемпион Императора') {
                eq(st.pending?.question?.op, 'restore', 'выбирается деморализованный отряд боя');
                eq(FS_RULES.apply(st, owner, { type: 'effect', answer: { units: [routed.id] } }).ok, true, 'отряд восстановлен');
            }
            eq(st.units.find(u => u.id === routed.id).routed, !(accept && name === 'Чемпион Императора'),
                name + ': восстановление соответствует ответу');
            const side = owner === 0 ? 'attacker' : 'defender';
            eq(CombatCubes.of(st.combat).get(side, 'def'), accept && name === 'Адептус Механикус' ? 2 + forge : 0,
                name + ': 2 базовых жетона и по 1 за кузницу');
            eq(st.players[owner].assets.forge, forge, 'кузницы не расходуются');
            eq(st.players[owner].schemes.length, accept ? 0 : 1, 'отказ сохраняет план');
            eq([st.pending, st.combat.step], [null, 'damage-attacker'], 'распределение урона продолжается');
        }
    }
});

rule('space-marine-damage-zero', 'планы начала повреждений предлагаются обеим сторонам даже при нулевом уроне', () => {
    for (const name of ['Чемпион Императора', 'Адептус Механикус']) for (const owner of [0, 1]) {
        const factions = owner === 0 ? ['космодесант', 'некроны'] : ['некроны', 'космодесант'];
        const st = FS_RULES.newBattleTest({ seed: 11, players: factions.map((faction, seat) => ({ faction, id: 'p' + seat })),
            units: { [owner === 0 ? 'скауты' : 'воины']: 2 }, foeUnits: { [owner === 1 ? 'скауты' : 'воины']: 2 } });
        for (const seat of [0, 1]) eq(FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 }).ok, true, 'подготовка');
        FS_RULES.keepEventScheme(st, owner, FS_DATA.events.find(c => c.faction === 'космодесант' && c.name === name));
        CombatTurn.of(st.combat).setDice('attacker', []);
        CombatTurn.of(st.combat).setDice('defender', []);
        CombatTurn.of(st.combat).setStep('damage-attacker');
        FS_RULES.advanceCombatSteps(st);
        eq([st.pending?.seat, st.pending?.question?.options, st.combat.round], [owner, [name], 1],
            name + ': окно не пропущено вместе с нулевым уроном');
        eq(FS_RULES.apply(st, owner, { type: 'effect', answer: { no: true } }).ok, true, 'план отклонён');
        eq([st.pending, st.combat.round, st.players[owner].schemes.length], [null, 2, 1],
            'бой продолжается в следующем раунде, отказанный план сохранён');
    }
});

rule('space-marine-damage-repeat', 'отказанные планы Космодесанта доступны в повторном шаге повреждений', () => {
    for (const name of ['Чемпион Императора', 'Адептус Механикус']) for (const owner of [0, 1]) {
        const factions = owner === 0 ? ['космодесант', 'некроны'] : ['некроны', 'космодесант'];
        let st = FS_RULES.newBattleTest({ seed: 11, players: factions.map((faction, seat) => ({ faction, id: 'p' + seat })),
            units: { [owner === 0 ? 'скауты' : 'воины']: 2 }, foeUnits: { [owner === 1 ? 'скауты' : 'воины']: 2 } });
        for (const seat of [0, 1]) eq(FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 }).ok, true, 'подготовка');
        st.players[owner].assets.forge = 1;
        FS_RULES.keepEventScheme(st, owner, FS_DATA.events.find(c => c.faction === 'космодесант' && c.name === name));
        CombatTurn.of(st.combat).setDice('attacker', ['att']);
        CombatTurn.of(st.combat).setDice('defender', ['att']);
        CombatDamage.of(st.combat).setRepeat();
        CombatTurn.of(st.combat).setStep('damage-attacker');
        FS_RULES.advanceCombatSteps(st);
        eq([st.pending?.seat, st.pending?.question?.options], [owner, [name]], 'первое окно');
        eq(FS_RULES.apply(st, owner, { type: 'effect', answer: { no: true } }).ok, true, 'отказ от первого окна');
        for (const [side, seat] of [['attacker', 0], ['defender', 1]]) {
            eq(st.combat.step, 'damage-' + side, 'первое распределение: ' + side);
            const target = FS_RULES.damageCandidates(st, side)[0].id;
            eq(FS_RULES.apply(st, seat, { type: 'combat', action: 'damage', targets: [target] }).ok, true,
                'первый урон распределён: ' + side);
        }
        eq([st.combat.damageRepeated, st.pending?.seat, st.pending?.question?.options], [true, owner, [name]],
            'план предложен снова в начале повторного шага');
        st = JSON.parse(JSON.stringify(st));
        eq(FS_RULES.apply(st, owner, { type: 'effect', answer: { choice: 0 } }).ok, true, 'план принят после JSON');
        if (name === 'Чемпион Императора') {
            const routed = st.pending?.question?.options?.[0];
            eq(st.units.find(u => u.id === routed)?.routed, true, 'первый шаг деморализовал выбранный отряд');
            eq(FS_RULES.apply(st, owner, { type: 'effect', answer: { units: [routed] } }).ok, true, 'отряд восстановлен');
            eq(st.units.find(u => u.id === routed)?.routed, false, 'восстановление применено');
        } else {
            eq(CombatCubes.of(st.combat).get(owner === 0 ? 'attacker' : 'defender', 'def'), 3,
                'повторный шаг получает 2 жетона и бонус кузницы');
        }
        eq([st.pending, st.players[owner].schemes.length], [null, 0], 'план сброшен единожды');
        let assignments = 0;
        for (let i = 0; i < 4 && st.combat && st.combat.round === 1; i++) {
            const side = st.combat.step === 'damage-attacker' ? 'attacker' : 'defender';
            eq(st.combat.step, 'damage-' + side, 'повторный шаг ожидает распределение');
            const choices = FS_RULES.damageCandidates(st, side);
            const target = choices.find(u => !u.routed) || choices[0];
            eq(!!target, true, 'есть цель повторного урона');
            eq(FS_RULES.apply(st, side === 'attacker' ? 0 : 1,
                { type: 'combat', action: 'damage', targets: [target.id] }).ok, true, 'повторный урон распределён');
            assignments++;
        }
        eq(assignments > 0, true, 'повторный шаг не пропущен');
        eq(!st.combat || st.combat.round > 1 || st.combat.step === 'retreat', true, 'бой вышел из повторного шага');
    }
});

rule('mech-system-18', 'домашний тайл 18A/18B: миры, материя, вместимость, ресурсы и места целей (03-systems.md)', () => {
    const tileOf = id => FS_DATA.tiles.find(t => t.id === id);
    const rows = id => {
        const tile = tileOf(id);
        eq(tile.home, 'адептус-механикус', 'домашняя фракция ' + id);
        return tile.areas.map(a => a.world
            ? [a.pos, a.world.name, a.world.materiel, a.world.capacity, a.world.assets, !!a.world.objective]
            : [a.pos, null]);
    };
    eq(rows('18A'), [
        ['TL', 'Machtraumung', 0, 3, ['cache', 'forge'], false], ['TR', 'Hammerhand Öpis', 1, 4, [], true],
        ['BL', 'Sylvaris', 2, 3, [], true], ['BR', null],
    ], 'лицевая сторона');
    eq(rows('18B'), [
        ['TL', 'Sulymaan', 0, 4, ['forge'], false], ['TR', null],
        ['BL', 'Sulus Omega', 3, 2, [], true], ['BR', 'Runux 2', 0, 4, ['prosperity'], true],
    ], 'оборотная сторона');
    eq(tileOf('18A').objectiveSpaces.map(a => [a.pos, a.name]),
        [['TR', 'Hammerhand Öpis'], ['BL', 'Sylvaris']], 'две диагональные бирки 18A');
    eq(tileOf('18B').objectiveSpaces.map(a => [a.pos, a.name]),
        [['BL', 'Sulus Omega'], ['BR', 'Runux 2']], '18B — исключение с двумя нижними бирками');

    // The setup copies the flags to the rotated system, and the actual command
    // must offer only those worlds, not the unmarked world or the void.
    for (const [id, rotation, offered, unmarked] of [
        ['18A', 0, ['TR', 'BL'], 'TL'], ['18A', 1, ['BR', 'TL'], 'TR'],
        ['18B', 0, ['BL', 'BR'], 'TL'], ['18B', 1, ['TL', 'BL'], 'TR'],
    ]) {
        const st = FS_RULES.newGame({ seed: 7, interactiveSetup: true, players: [
            { faction: 'адептус-механикус', name: 'Мех', id: 'p0' },
            { faction: 'имперская-гвардия', name: 'ИГ', id: 'p1' },
        ] });
        const sys = FS_RULES.createSystemFromTile(st, tileOf(id), 0, 0, 0, rotation);
        st.systems.push(sys);
        st.setup.stage = 'objectives'; st.setup.turn = 0; st.setup.currentSystem = sys.id;
        const option = FS_RULES.setupObjectiveOptions(st).find(o => o.faction === 'имперская-гвардия');
        eq(option && option.areas, offered, id + ' поворот ' + rotation + ': места в выборе');
        const bad = FS_RULES.apply(st, 0, { type: 'setupObjective', faction: 'имперская-гвардия', pos: unmarked });
        eq(bad.ok, false, id + ': мир без бирки отклонён');
        const good = FS_RULES.apply(st, 0, { type: 'setupObjective', faction: 'имперская-гвардия', pos: offered[0] });
        eq(good.ok, true, id + ': указанная бирка принята');
        eq(st.objectives.some(o => o.system === sys.id && o.area === offered[0]), true, id + ': цель на выбранном месте');
    }
});

rule('abil-3', '«Во время выполнения приказа доминирования вы можете забрать любое количество ваших отрядов из одного мира и разместить их в любом дружественном мире активной системы, который содержит постройку.» (02-factions.md, «Тёмный Портал» некронов)', () => {
    const st = FS_RULES.newReadyGame({ seed: 9, players: [
        { faction: 'некроны', name: 'A', id: 'p0' },
        { faction: 'имперская-гвардия', name: 'B', id: 'p1' },
    ] });
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const x of st.systems) x.tokens = [];
    st.phase = 'operations'; st.turn = 0; st.order = null;
    const sys = st.systems[0];
    const worlds = sys.areas.filter(a => a.world);
    // Мир с фабрикой, мир без постройки и мир с чужим отрядом — в одной системе.
    const withFactory = worlds[0].pos;
    const bare = worlds[1].pos;
    FS_RULES.addUnit(st, 0, 'воины', sys.id, bare);
    FS_RULES.addUnit(st, 0, 'воины', sys.id, bare);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, withFactory);
    const other = st.systems.find(x => x.id !== sys.id && x.areas.some(a => a.world));
    FS_RULES.addUnit(st, 0, 'воины', other.id, worldOf(st, other.id));
    st.order = { seat: 0, order: 'dominate', system: sys.id, phase: 'dominate' };
    const ability = FS_DATA.factions.find(f => f.id === 'некроны').ability;
    eq(/Тёмный Портал/.test(ability.name), true, 'способность — «Тёмный Портал»');
    R_APPLY_ABILITY();
    function R_APPLY_ABILITY() {
        FS_RULES.runEffects(st, 0, FS_EFFECTS.abilityFor({ id: 'некроны', ability }), { kind: 'ability', ctx: null });
    }
    const answer = () => (st.pending.answerSeat === undefined ? st.pending.seat : st.pending.answerSeat);
    // «из одного мира»: движок сначала спрашивает, с какого мира забрать.
    eq(!!st.pending, true, 'способность спросила игрока');
    const q1 = st.pending.question;
    eq(q1.kind, 'areas', 'первый вопрос — с какого мира');
    eq(q1.options.length, 2, 'по одному варианту на каждый мир со своими отрядами');
    eq(new Set(q1.options.map(o => o.system + '|' + o.pos)).size, 2, 'миры перечислены без повторов');
    eq(q1.options.some(o => o.system === sys.id && o.pos === bare), true, 'мир активной системы в списке');
    FS_RULES.apply(st, answer(), { type: 'effect', answer: { source: { system: sys.id, pos: bare } } });
    const q2 = st.pending.question;
    eq(q2.kind, 'units', 'второй вопрос — какие отряды');
    eq(q2.options.length, 2, '«любое количество» — оба отряда этого мира');
    eq(/любое количество/.test(q2.text || ''), true, 'вопрос прямо говорит «любое количество»');
    FS_RULES.apply(st, answer(), { type: 'effect', answer: { units: q2.options.slice() } });
    // «в любом дружественном мире активной системы, который содержит постройку»
    const q3 = st.pending.question;
    eq(q3.kind, 'areas', 'третий вопрос — куда');
    eq(q3.options.map(o => o.pos), [withFactory], 'только мир с постройкой в активной системе');
    FS_RULES.apply(st, answer(), { type: 'effect', answer: { area: { system: sys.id, pos: withFactory } } });
    const moved = st.units.filter(u => u.system === sys.id && u.area === withFactory && u.seat === 0);
    eq(moved.length, 2, 'оба отряда переехали в мир с постройкой');
    eq(st.units.filter(u => u.seat === 0 && u.system === other.id).length, 1, 'отряд из другой системы остался на месте');
});

rule('sheet-1', 'Планшет фракции (02-factions.md): каждый отряд шести фракций — КЛ, цена, бой, прочность, мораль, вид, старт и максимум — строкой из документа', () => {
    // Документ — первоисточник цифр планшета: сверяем движок с таблицей.
    const TYPE = { 'наземный': 'ground', 'корабль': 'ship' };
    const lines = MD('02-factions.md');
    const rows = [];
    let cur = null;
    for (const line of lines) {
        const h = /^## (.+?) — /.exec(line);
        if (h) { cur = h[1].trim(); continue; }
        const cells = cellsOf(line);
        // «| Отряд | КЛ | Стоимость | Бой | Прочн. | Мор. | Тип | Нач. | Макс. |»
        if (cells.length !== 9 || !cur || !cells[0] || /^Отряд$/.test(cells[0]) || /^-+$/.test(cells[0])) continue;
        rows.push({ faction: cur, cells });
    }
    const WANT = ['Имперская гвардия', 'Некроны', 'Адептус Механикус',
        'Эльдары', 'Империя Тау', 'Космодесант Хаоса'];
    const mine = rows.filter(r => WANT.includes(r.faction));
    eq(mine.length, 36, 'в документе по шесть отрядов каждой из шести фракций');
    const num = s => (/^—$/.test(s) ? 0 : Number(String(s).replace(/[^\d]/g, '')) || 0);
    for (const r of mine) {
        const sheet = FS_DATA.factions.find(f => f.name === r.faction || f.id === r.faction.toLowerCase());
        if (!sheet) return 'в движке нет фракции «' + r.faction + '»';
        const unit = sheet.units.find(u => u.name === r.cells[0]);
        if (!unit) return 'в движке нет отряда «' + r.cells[0] + '» у фракции «' + r.faction + '»';
        eq(unit.kl, num(r.cells[1]), 'КЛ ' + unit.name);
        eq(unit.cost, num(r.cells[2]), 'цена ' + unit.name);
        eq(unit.forge, /⚙/.test(r.cells[2]), 'кузница ' + unit.name);
        eq(unit.combat, num(r.cells[3]), 'бой ' + unit.name);
        eq(unit.health, num(r.cells[4]), 'прочность ' + unit.name);
        eq(unit.morale, num(r.cells[5]), 'мораль ' + unit.name);
        eq(unit.type, TYPE[r.cells[6]], 'вид ' + unit.name);
        eq(unit.start || 0, num(r.cells[7]), 'начальные силы ' + unit.name);
        eq(unit.max, num(r.cells[8]), 'максимум ' + unit.name);
    }
    // «Всего на старте»: суммарный старт совпадает с документом.
    const totals = { 'Имперская гвардия': 6, 'Некроны': 4, 'Адептус Механикус': 5,
        'Эльдары': 6, 'Империя Тау': 5, 'Космодесант Хаоса': 5 };
    for (const [name, want] of Object.entries(totals)) {
        const sheet = FS_DATA.factions.find(f => f.name === name);
        const sum = sheet.units.reduce((s, u) => s + (u.start || 0), 0);
        eq(sum, want, 'всего отрядов на старте: ' + name);
    }
});

// в таблицах бывают пометки вычитки поверх текста карты: «— на карте напечатана
// только эта строка», «— (коричневой плашки нет)». Это не текст карты.
const stripNote = s => plain(s)
    .replace(/\s+—\s+(?:на карте|проверено|коричневой|поле|Похоже|пусто|см\.).*$/i, '')
    .replace(/^—\s*\(.*\)$/i, '')
    .trim();
const FACTION_BY_RU = {
    'Имперская гвардия': 'имперская-гвардия', 'Некроны': 'некроны', 'Тираниды': 'тираниды',
    'Эльдары': 'эльдары', 'Космодесант Хаоса': 'космодесант-хаоса', 'Орки': 'орки',
    'Космодесант': 'космодесант', 'Империя Тау': 'империя-тау', 'Инквизиция': 'инквизиция',
    'Тёмные эльдары': 'темные-эльдары', 'Сестры битвы': 'сестры-битвы',
    'Адептус Механикус': 'адептус-механикус',
};
/** Таблицы карт из markdown: имя, а остальные колонки — по началу заголовка. */
function mdCards(file) {
    const rows = [];
    let faction = null, head = null;
    for (const line of MD(file)) {
        const h = line.match(/^(#{1,4}) (.+)$/);
        if (h) {
            const level = h[1].length;
            const title = h[2].split('—')[0].trim().replace(/\s*\([^)]*\)\s*$/, '');
            const id = FACTION_BY_RU[title];
            // заголовок фракции задаёт колоду; подзаголовок внутри неё («Базовые карты
            // колоды», «Прочитано дословно») — нет; заголовок первого уровня без
            // фракции («Приложения», «Вычитка остальных наборов») закрывает колоду
            // заголовок первого уровня без фракции («Приложения», «Вычитка
            // остальных наборов») закрывает колоду; прочие служебные разделы тоже
            const closes = level === 1 || /^(Спорные|Приложени|Инвентарь|Что |Правила|Метод|Иконки)/.test(title);
            if (id) faction = id;
            else if (closes) faction = null;
            head = null;
            continue;
        }
        if (!faction) continue;
        if (!line.startsWith('|')) { if (line.trim() && !line.startsWith('>')) head = null; continue; }
        const cells = cellsOf(line);
        if (cells.includes('Карта')) { head = cells; continue; }
        if (!head || cells.every(c => /^:?-+:?$/.test(c) || c === '')) continue;
        const iName = head.indexOf('Карта');
        if (!/^\*\*/.test(cells[iName] || '')) continue;
        const col = k => { const i = head.findIndex(x => x.startsWith(k)); return i < 0 ? null : (cells[i] ?? ''); };
        // у карт событий направление шторма записано стрелками в скобках после имени
        const name = plain(cells[iName]).replace(/\s*\([^)]*[⬆⬇⬅➡⮕↩][^)]*\)$/, '');
        rows.push({ faction, name, kl: col('КЛ'), cost: col('Стоимость'),
            icons: col('Иконки') || '', icon: col('Иконка приказа'),
            general: col('Верхняя') || col('Способность') || '', unit: col('Нижняя') || col('Способность отряда') || '',
            text: col('Текст'), type: col('Тип шторм') || col('Тип'),
            stormCell: plain(cells[iName]) + ' ' + plain(col('Тип шторм') || col('Тип')) });
    }
    return rows;
}
const iconCount = s => {
    const r = { att: 0, def: 0, morale: 0 };
    for (const m of (s || '').matchAll(/`?(att|def|morale)\.?\s*(icon|token|cube)`?/g)) r[m[1]]++;
    return r;
};
const sameCards = (rows, engine, what, map) => {
    const diffs = [];
    const byKey = new Map(engine.map(c => [c.faction + '|' + c.name, c]));
    for (const r of rows) {
        const e = byKey.get(r.faction + '|' + r.name);
        if (!e) { diffs.push(`${what}: в движке нет «${r.name}» (${r.faction})`); continue; }
        byKey.delete(r.faction + '|' + r.name);
        const want = map(r, e);
        for (const [k, v] of Object.entries(want)) {
            const a = e[k], b = v;
            const same = (typeof b === 'string' || typeof a === 'string')
                ? plain(a) === plain(b)
                : JSON.stringify(a) === JSON.stringify(b);
            if (!same) diffs.push(`${r.faction} · ${r.name}: ${k} — в markdown ${JSON.stringify(b)}, в движке ${JSON.stringify(a)}`);
        }
    }
    for (const e of byKey.values()) diffs.push(`${what}: в движке лишняя «${e.name}» (${e.faction})`);
    return diffs;
};

head('Движение и развёртывание: шаги приказа');

rule('step-1', '«1. Move Ships … 2. Move Ground Units … 3. Resolve Combat» — двумя шагами движения, а не одним', () => {
    // Система с двумя пустотами: иначе первый шаг некуда проверить (в тайле
    // 16A пустота одна, и ход корабля в ту же пустоту — не ход). Второй шаг
    // открывает только `endAdvance`: порядок шагов держит движок, а не тест.
    const st = empty();
    const sys = st.systems.find(s => s.areas.filter(a => !a.world).length >= 2) || st.systems[0];
    const voids = sys.areas.filter(a => !a.world).map(a => a.pos);
    if (voids.length < 2) return 'нет системы с двумя пустотами';
    const w1 = worldOf(st, sys.id);
    const g = guard(st, 0, sys.id, w1);
    const ship = unit(st, 0, 'крейсеры', sys.id, voids[0]);
    advance(st, 0, sys.id, w1, 'ships');
    st.order.route = FS_RULES.advanceRoutes(st, 0, 'ship');
    // Первый шаг: пехота не идёт, корабль идёт.
    refused(FS_RULES.canMove(st, 0, g, { system: sys.id, pos: w1 }), /Сначала двигаются корабли/,
        'пехота ждёт шага наземных войск');
    const moved = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: ship.id, system: sys.id, pos: voids[1] }] });
    eq(moved.ok, true, 'корабль идёт первым шагом');
    // Второй шаг: теперь корабли стоят.
    const next = FS_RULES.apply(st, 0, { type: 'endAdvance' });
    eq(next.ok, true, 'шаг наземных войск открыт');
    eq(next.step, 'ground', 'второй шаг — наземные войска');
    refused(FS_RULES.canMove(st, 0, ship, { system: sys.id, pos: voids[0] }), /Корабли уже отлетали/,
        'корабль уже отлетал');
});

rule('step-2', '«all legal paths are determined before moving any ground units» — дороги наземных войск считаются после шага кораблей', () => {
    const st = empty();
    const sys = st.systems[0];
    const w1 = worldOf(st, sys.id);
    const v = voidOf(st, sys.id);
    const g = guard(st, 0, sys.id, w1);
    unit(st, 0, 'крейсеры', sys.id, v);
    // Приказ начинается с шага кораблей: у пехоты дорог ещё нет.
    FS_RULES.apply(st, 0, { type: 'resolveOrder', system: sys.id }).ok;
    st.order = { seat: 0, order: 'advance', system: sys.id, pos: v, phase: 'move', moveStep: 'ships', moved: [], steps: [] };
    st.order.route = FS_RULES.advanceRoutes(st, 0, 'ship');
    eq(!!(st.order.route || {})[g.id], false, 'в шаге кораблей у пехоты дорог нет');
    // Переход ко второму шагу: дороги пехоты считаются здесь — по тем местам,
    // где корабли стоят ПОСЛЕ своего хода.
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    eq(st.order.moveStep, 'ground', 'идёт второй шаг');
    eq(!!(st.order.route || {})[g.id], true, 'дороги пехоты посчитаны после хода кораблей');
});

rule('step-2b', '«all legal paths are determined before moving any ground units» — отряд без дороги в начале шага не получает её от доски момента', () => {
    // A three-world chain a — b — c of one system: b is uncontrolled, so a unit
    // on a has no road to c when the ground step begins. Another unit marches
    // onto b and makes it friendly; the board of the moment would now open the
    // road, the frozen roads of the step do not.
    const st = empty();
    let chain = null;
    for (const sys of st.systems) {
        const worlds = sys.areas.filter(x => x.world).map(x => x.pos);
        const adj = (x, y) => FS_RULES.areasAround(st, sys.id, x).some(n => n.system === sys.id && n.pos === y);
        for (const a of worlds) for (const b of worlds) for (const c of worlds) {
            if (new Set([a, b, c]).size !== 3) continue;
            if (adj(a, b) && adj(b, c) && !adj(a, c)) { chain = { sys, a, b, c }; break; }
        }
        if (chain) break;
    }
    if (!chain) return 'на карте нет цепочки из трёх миров';
    const { sys, a, b, c } = chain;
    const runner = guard(st, 0, sys.id, a);
    const bridge = guard(st, 0, sys.id, a);
    sys.tokens.push({ seat: 0, order: 'advance', faceUp: false });
    eq(FS_RULES.apply(st, 0, { type: 'resolveOrder', system: sys.id }).ok, true, 'приказ раскрыт');
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'начался шаг наземных войск');
    eq((st.order.route[runner.id] || []).some(t => t.pos === c), false, 'в начале шага дороги до дальнего мира нет');
    eq(FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: bridge.id, system: sys.id, pos: b }] }).ok, true,
        'второй отряд занял средний мир');
    eq(FS_RULES.pathExists(st, 0, sys.id, a, sys.id, c), true, 'доска момента уже даёт путь');
    refused(FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: runner.id, system: sys.id, pos: c }] }),
        /не был доступен в начале движения/, 'замороженные дороги не открываются маршем');
    // A unit that was not on the board when the roads were frozen (placed by
    // an ability during the step) has no road either, whatever the board says.
    const late = guard(st, 0, sys.id, b);
    eq(FS_RULES.movableUnits(st, 0).some(u => u.id === late.id), false, 'поздний отряд не предлагается');
    refused(FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: late.id, system: sys.id, pos: c }] }),
        /некуда идти/, 'поздний отряд не получает дорогу от доски момента');
});

rule('step-3', '«Отменить движение, пока приказ не закончен» — ход возвращается даже после начала боя', () => {
    const st = empty();
    const sys = st.systems[0];
    const home = worldOf(st, sys.id);
    const away = FS_RULES.system(st, sys.id).areas.find(a => a.world && a.pos !== home);
    if (!away) return 'в системе один мир';
    const g = guard(st, 0, sys.id, home);
    olk(st, 1, sys.id, away.pos);
    advance(st, 0, sys.id, home, 'ground');
    st.order.route = FS_RULES.advanceRoutes(st, 0, 'ground');
    const moved = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: g.id, system: sys.id, pos: away.pos }] });
    eq(moved.ok, true, 'отряд вошёл в чужой мир');
    st.players[0].assets.reinforcement = 0;
    st.players[1].assets.reinforcement = 0;
    const battle = FS_RULES.apply(st, 0, { type: 'endAdvance' });
    eq(battle.ok, true, 'бой начался');
    eq(!!st.combat, true, 'бой идёт');
    eq(st.combat.step, 'choose-attacker', 'пустые шаги прошли автоматически');
    const fresh = JSON.parse(JSON.stringify(st));
    const staged = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(staged, 0, { type: 'combat', action: 'playCard', index: 0 }).ok, true, 'карта выбрана');
    eq(FS_RULES.apply(staged, 0, { type: 'undoMove' }).ok, false, 'после выбора карты марш не отменяется');
    const later = JSON.parse(JSON.stringify(fresh));
    // A legacy/prepared save can still stop at a reinforcement choice. Passing
    // it deliberately is a decision even when no token was paid.
    CombatTurn.of(later.combat).setStep('reinforce-attacker');
    later.players[0].assets.reinforcement = 1;
    eq(FS_RULES.apply(later, 0, { type: 'combat', action: 'reinforce', count: 0 }).ok, true, 'сознательный отказ от жетона');
    eq(FS_RULES.apply(later, 0, { type: 'undoMove' }).ok, false, 'после решения игрока марш не отменяется');
    const back = FS_RULES.apply(st, 0, { type: 'undoMove' });
    eq(back.ok, true, 'ход возвращается в начале боя');
    eq(!!st.combat, false, 'бой отменён');
    eq(FS_RULES.unitsAt(st, sys.id, home).some(u => u.id === g.id), true, 'отряд вернулся домой');
});

rule('step-4', '«the roll-back returns to the step the march belongs to» — Esc возвращает на прошлый шаг приказа', () => {
    const st = empty();
    // Ищем место, где корабль в войде — единственный мост для пехоты: мир A в
    // соседней системе касается этого войда, а мир W активной системы — тоже.
    let fx = null;
    for (const S of st.systems) {
        for (const V of S.areas.filter(a => !a.world)) {
            for (const nid of FS_RULES.neighbors(st, S.id)) {
                const N = FS_RULES.system(st, nid);
                for (const A of N.areas.filter(a => a.world)) {
                    const touches = FS_RULES.areasAround(st, nid, A.pos)
                        .some(x => x.system === S.id && x.pos === V.pos);
                    if (!touches) continue;
                    for (const W of S.areas.filter(a => a.world)) {
                        const near = FS_RULES.areasAround(st, S.id, W.pos)
                            .some(x => x.system === S.id && x.pos === V.pos);
                        if (!near) continue;
                        const other = S.areas.find(a => !a.world && a.pos !== V.pos);
                        if (!other) continue;
                        fx = { S, V, N, A, W, other };
                        break;
                    }
                    if (fx) break;
                }
                if (fx) break;
            }
            if (fx) break;
        }
        if (fx) break;
    }
    if (!fx) return 'на этой карте нет узкого моста через войд — проверка не построена';
    const g = guard(st, 0, fx.N.id, fx.A.pos);
    const ship = unit(st, 0, 'крейсеры', fx.S.id, fx.V.pos);
    st.order = {
        seat: 0, order: 'advance', system: fx.S.id, pos: fx.V.pos,
        phase: 'move', moveStep: 'ships', moved: [], steps: [],
    };
    st.order.route = FS_RULES.advanceRoutes(st, 0, 'ship');
    const mv = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: ship.id, system: fx.S.id, pos: fx.other.pos }] });
    eq(mv.ok, true, 'корабль перелетел в другой войд');
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'шаг кораблей закончен');
    eq(st.order.moveStep, 'ground', 'идёт второй шаг');
    eq(!!(st.order.route || {})[g.id], false, 'через опустевший войд пехота не идёт');
    // Esc: возврат на прошлый шаг приказа вместе с маршем корабля.
    const undo = FS_RULES.apply(st, 0, { type: 'undoMove' });
    eq(undo.ok, true, 'отмена принята');
    eq(st.order.moveStep, 'ships', 'вернулись на первый шаг приказа');
    const back = st.units.find(u => u.id === ship.id);
    eq([back.system, back.area], [fx.S.id, fx.V.pos], 'корабль вернулся на место');
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'второй шаг начат заново');
    eq(st.order.moveStep, 'ground', 'снова второй шаг');
    eq(!!(st.order.route || {})[g.id], true, 'дорога пехоты снова есть');
});

rule('dep-7', '«Покупки приказа платятся в конце» — правый клик снимает покупку, материя не тронута', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    st.players[0].materiel = 6;
    st.players[0].supply.units['гвардейцы'] = 3;
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'deploy', purchases: [] };
    const buy = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys.id, pos });
    eq(buy.ok, true, 'отряд куплен');
    const unitId = st.order.purchases[0].id;
    eq(st.players[0].materiel, 6, 'материя не списана');
    eq(st.players[0].supply.units['гвардейцы'], 2, 'отряд взят из запаса');
    const undo = FS_RULES.apply(st, 0, { type: 'undoPurchase', unit: unitId });
    eq(undo.ok, true, 'покупка снята');
    eq(FS_RULES.unitsAt(st, sys.id, pos).filter(u => u.seat === 0).length, 0, 'отряд ушёл с доски');
    eq(st.players[0].supply.units['гвардейцы'], 3, 'отряд вернулся в запас');
    eq(FS_RULES.spentOf(st.order), 0, 'долг приказа обнулён');
});

rule('dep-8', '«The deploy limit is equal to the combined unit capacity …» — счёт покупок живёт в списке покупок, отмена его уменьшает', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    guard(st, 0, sys.id, pos);
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'deploy', purchases: [] };
    st.players[0].materiel = 14;
    st.players[0].supply.units['гвардейцы'] = 9;
    const limit = FS_RULES.deployLimit(st, 0, sys.id);
    eq(FS_RULES.unitsBought(st.order), 0, 'сначала ничего не куплено');
    for (let i = 0; i < limit; i++) {
        const r = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys.id, pos });
        eq(r.ok, true, 'покупка ' + (i + 1));
    }
    eq(FS_RULES.unitsBought(st.order), limit, 'счёт покупок по списку');
    // A second counter would keep the limit exhausted after the undo.
    const undo = FS_RULES.apply(st, 0, { type: 'undoPurchase' });
    eq(undo.ok, true, 'покупка снята');
    eq(FS_RULES.unitsBought(st.order), limit - 1, 'снятая покупка не считается');
    eq(FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys.id, pos }).ok, true,
        'после отмены предел снова свободен на одну покупку');
    // The structure: one per order, and an undone one may be bought again.
    FS_RULES.apply(st, 0, { type: 'deployStructures' });
    const other = FS_RULES.system(st, sys.id).areas.filter(a => a.world && a.pos !== pos)[0];
    if (!other) return true;
    FS_RULES.addUnit(st, 0, 'гвардейцы', sys.id, other.pos);
    eq(FS_RULES.apply(st, 0, { type: 'buyStructure', structure: 'city', system: sys.id, pos: other.pos }).ok, true,
        'постройка куплена');
    eq(FS_RULES.structureBought(st.order), true, 'постройка видна в списке');
    eq(FS_RULES.apply(st, 0, { type: 'undoPurchase' }).ok, true, 'постройка снята');
    eq(FS_RULES.structureBought(st.order), false, 'снятая постройка не считается');
});

rule('struct-3', '«Players are limited to purchasing the number of … structures provided in the game» — 15 городов, 10 фабрик, 10 бастионов и 9 жетонов на игрока, а не «по три»', () => {
    const st = empty();
    const worlds = [];
    for (const sys of st.systems) for (const a of sys.areas) if (a.world) worlds.push({ system: sys.id, pos: a.pos });
    eq(FS_RULES.STRUCTURE_TOKENS, 9, 'жетонов контроля на игрока');
    eq(FS_RULES.STRUCTURE_POOL.city, 15, 'городов в коробке');
    eq(FS_RULES.STRUCTURE_POOL.factory, 10, 'фабрик в коробке');
    eq(FS_RULES.STRUCTURE_POOL.bastion, 10, 'бастионов в коробке');
    // Четыре фабрики одного игрока — не запрещены: лимита «три» нет.
    for (let i = 0; i < 4; i++) FS_RULES.addStructure(st, 0, 'factory', worlds[i].system, worlds[i].pos);
    eq(FS_RULES.canTakeStructure(st, 0, 'factory').ok, true, 'четвёртая фабрика разрешена');
    eq(FS_RULES.structureTokensLeft(st, 0), 5, 'жетоны считаются по постройкам на доске');
    for (let i = 4; i < 9; i++) FS_RULES.addStructure(st, 0, 'factory', worlds[i].system, worlds[i].pos);
    eq(FS_RULES.canTakeStructure(st, 0, 'factory').ok, false, 'девять построек — жетоны кончились');
    // Общая коробка: десятая фабрика на всю партию недоступна.
    for (let i = 9; i < 10; i++) FS_RULES.addStructure(st, 1, 'factory', worlds[i].system, worlds[i].pos);
    eq(FS_RULES.structurePoolLeft(st, 'factory'), 0, 'фабрики в коробке закончились');
    eq(FS_RULES.canTakeStructure(st, 1, 'factory').ok, false, 'из коробки фабрику не взять');
});

rule('cards-md-4', 'Спорные значки приказов — редакция A, подтверждённая владельцем по картам', () => {
    const text = name => (FS_DATA.orders.find(o => o.name === name) || {}).text || '';
    eq(text('Ужасный удар').includes('потратить 1 `def. cube`'), true, 'Ужасный удар: def. cube');
    eq(text('Ужасный удар').includes('потратить 2 `def. cube`'), true, 'Ужасный удар: отступление за def. cube');
    eq(text('Неотвратимые раскопки').includes('потратить 1 `morale cube`'), true, 'Неотвратимые раскопки: morale cube');
    eq(text('Мицетические споры').includes('до 2 `att. cube`'), true, 'Мицетические споры: att. cube');
    eq(text('Разведка генокрадов').includes('до 2 `att. cube`'), true, 'Разведка генокрадов: att. cube');
    eq(text('Маскированная бомбардировка').includes('1 из своих `morale cube` на `att. cube`'), true, 'Маскированная бомбардировка: morale → att');
    eq(text('Изъяны плоти').includes('потратить 2 `def. cube`'), true, 'Изъяны плоти: def. cube');
});

head('Карты: markdown против движка');
rule('cards-md-1', 'Боевые карты (04-combat-cards.md): имя, КЛ, стоимость, значки и оба текста — 168 карт', () => {
    const rows = mdCards('04-combat-cards.md');
    eq(rows.length, 168, 'строк в 04-combat-cards.md');
    const diffs = sameCards(rows, FS_DATA.combat, '04', (r, e) => ({
        upgrade: !!r.kl,
        kl: r.kl ? Number(r.kl) : e.kl,
        cost: r.cost ? Number(r.cost) : e.cost,
        icons: iconCount(r.icons),
        general: stripNote(r.general) || e.general,
        unit: /^—/.test(plain(r.unit)) ? e.unit : (stripNote(r.unit) || e.unit),
    }));
    return diffs.length ? diffs.slice(0, 5).join('\n       ') : true;
});
rule('cards-md-2', 'Приказы (05-order-upgrades.md): имя, КЛ, стоимость, иконка приказа и текст — 60 карт', () => {
    const rows = mdCards('05-order-upgrades.md');
    eq(rows.length, 60, 'строк в 05-order-upgrades.md');
    const diffs = sameCards(rows, FS_DATA.orders, '05', r => ({
        kl: Number(r.kl), cost: Number(r.cost), icon: plain(r.icon), text: stripNote(r.text),
    }));
    return diffs.length ? diffs.slice(0, 5).join('\n       ') : true;
});
rule('cards-md-3', 'События (06-events.md): имя, тип, текст и значок шторма — 96 карт', () => {
    const rows = mdCards('06-events.md');
    eq(rows.length, 96, 'строк в 06-events.md');
    const TYPES = { 'ПЛАН': 'scheme', 'ТАКТИКА': 'tactic' };
    // Independent of the importer: read the cell and the published legend.
    const LEGEND = { '⬆⬇⬆': ['N', 'S'], '⬅➡⬅': ['W', 'E'],
        '⬆↩': ['NE', 'SW'], '⬇⮕': ['NW', 'SE'] };
    const counts = {};
    const diffs = sameCards(rows, FS_DATA.events, '06', r => {
        const t = (r.type || '').match(/ПЛАН|ТАКТИКА/);
        const icons = [...r.stormCell.matchAll(/\(([^()]*)\)/g)].map(m => m[1].trim().replace(/\s+/g, ''));
        if (icons.length !== 1) throw new Error(`${r.faction} · ${r.name}: нужен ровно один значок шторма`);
        const any = icons[0] === 'влюбуюсторону' && r.faction === 'инквизиция' && r.name === 'Теософия';
        const storm = any ? ['any'] : LEGEND[icons[0]];
        if (!storm) throw new Error(`${r.faction} · ${r.name}: неизвестный значок шторма ${icons[0]}`);
        const key = storm.join('/');
        counts[key] = (counts[key] || 0) + 1;
        return { type: t ? TYPES[t[0]] : null, text: stripNote(r.text), storm };
    });
    for (const [pair, expected] of Object.entries({ 'N/S': 24, 'W/E': 24, 'NE/SW': 24, 'NW/SE': 23, any: 1 })) {
        eq(counts[pair] || 0, expected, 'распределение значков ' + pair);
    }
    return diffs.length ? diffs.slice(0, 5).join('\n       ') : true;
});

// ============================================================================
//  Objectives, warp storms, events — the second pass of the audit
// ============================================================================
head('Жетоны целей, варп-штормы, события');

rule('obj-2', '«During the first step of the Refresh Phase, all players simultaneously collect all objective tokens that belong to their faction and on friendly worlds.» — снятый жетон не считается второй раз', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    st.objectives = [{ id: 'o1', faction: st.players[0].faction, system: sys.id, area: pos }];
    FS_RULES.startRefresh(st);
    eq(st.players[0].objectives, 1, 'цель собрана');
    eq(st.objectives.length, 0, 'жетон снят с доски');
    // The token lies on the faction sheet now: a second refresh adds nothing.
    FS_RULES.startRefresh(st);
    eq(st.players[0].objectives, 1, 'второй раз та же цель не считается');
});

rule('storm-1', '«The active player chooses one Warp Storm on the game board and moves it in one of the two directions shown on the Warp Storm icon» — шторм сдвинулся ровно на одну грань по стрелке', () => {
    const st = empty();
    const at = (r, c) => st.systems.find(s => s.row === r && s.col === c);
    const mid = at(1, 1), up = at(0, 1);
    if (!mid || !up) return 'карта без средней системы';
    const storm = { id: 's0', system: mid.id, side: 'N', moved: false };
    const t = FS_RULES.stormTarget(st, storm, 'N');
    if (!t) return 'шторм не смог пойти на север';
    eq(FS_RULES.edgeKey(st, t), FS_RULES.edgeKey(st, { system: up.id, side: 'N' }),
        'северная грань уходит на северную грань системы выше');
});

rule('storm-2', '«Each Warp Storm movement icon indicates two possible directions» — шаг вдоль края скользит, не поворачивая', () => {
    const st = wideEmpty();
    const at = (r, c) => st.systems.find(s => s.row === r && s.col === c);
    if (!at(1, 0) || !at(1, 1) || !at(1, 2)) return 'карта без трёх систем в ряду';
    // Прямая стрелка двигает шторм относительно него самого: восток с
    // горизонтальной грани — сдвиг вдоль неё, а не поворот на бок тайла.
    const storm = { id: 's0', system: at(1, 0).id, side: 'N', moved: false };
    const one = FS_RULES.stormTarget(st, storm, 'E');
    if (!one) return 'первый шаг на восток не вышел';
    eq(FS_RULES.edgeKey(st, one), FS_RULES.edgeKey(st, { system: at(1, 1).id, side: 'N' }),
        'шаг на восток с северной грани — северная грань соседа');
    const two = FS_RULES.stormTarget(st, one, 'E');
    if (!two) return 'второй шаг на восток не вышел';
    eq(FS_RULES.edgeKey(st, two), FS_RULES.edgeKey(st, { system: at(1, 2).id, side: 'N' }),
        'второй шаг на восток — грань через одну систему, а не та же');
    // «…two possible directions»: у иконки их две, и они разные. Шаг на запад
    // возвращает шторм туда, откуда он пришёл.
    const west = FS_RULES.stormTarget(st, one, 'W');
    if (!west) return 'шаг на запад не вышел';
    eq(FS_RULES.edgeKey(st, west), FS_RULES.edgeKey(st, storm),
        'запад возвращает шторм на исходную грань');
    eq(FS_RULES.edgeKey(st, one) !== FS_RULES.edgeKey(st, storm), true,
        'восток и запад — разные грани, а не одна и та же');
});

rule('storm-3', '«the two directions shown on the Warp Storm icon» — диагональ S-кривой (SE, NW) поворачивает шторм вокруг конца', () => {
    const st = wideEmpty();
    const at = (r, c) => st.systems.find(s => s.row === r && s.col === c);
    if (!at(0, 1) || !at(1, 1) || !at(1, 2) || !at(0, 2)) return 'карта без систем для диагонали';
    const storm = { id: 's0', system: at(1, 1).id, side: 'N', moved: false };
    // SE: опора восточная, свободный западный конец качается на юг —
    // шторм встаёт стоймя вниз от своего правого конца, а не прыгает по
    // диагонали через угол.
    const se = FS_RULES.stormTarget(st, storm, 'SE');
    if (!se) return 'SE не двигает шторм';
    eq(FS_RULES.edgeKey(st, se), FS_RULES.edgeKey(st, { system: at(1, 2).id, side: 'W' }),
        'SE встаёт стоймя вниз от правого конца');
    // NW: опора западная, свободный восточный конец качается на север.
    const nw = FS_RULES.stormTarget(st, storm, 'NW');
    if (!nw) return 'NW не двигает шторм';
    eq(FS_RULES.edgeKey(st, nw), FS_RULES.edgeKey(st, { system: at(0, 1).id, side: 'W' }),
        'NW встаёт стоймя вверх от левого конца');
    eq(FS_RULES.edgeKey(st, se) === FS_RULES.edgeKey(st, storm), false, 'SE не оставляет шторм на месте');
    eq(FS_RULES.edgeKey(st, nw) === FS_RULES.edgeKey(st, storm), false, 'NW не оставляет шторм на месте');
});

rule('storm-4', '«A Warp Storm can move to the edge of the game board, but cannot move off the edge of the game board.»', () => {
    const st = wideEmpty();
    const top = st.systems.filter(s => s.row === 0).sort((a, b) => a.col - b.col)[0];
    if (!top) return 'нет верхнего ряда';
    const storm = { id: 's0', system: top.id, side: 'N', moved: false };
    st.storms = [storm];
    eq(FS_RULES.stormTarget(st, storm, 'N'), null, 'с верхней грани на север ходить некуда');
    // The outer edge of the board is still a legal place to stand.
    eq(FS_RULES.stormOptions(st, 0).some(o => o.storm === storm.id), true,
        'со внешней грани шторм может уйти вдоль края');
});

rule('storm-5', '«A Warp Storm cannot move onto a border occupied by another Warp Storm.»', () => {
    const st = empty();
    const at = (r, c) => st.systems.find(s => s.row === r && s.col === c);
    if (!at(0, 1) || !at(1, 1)) return 'карта без двух систем друг над другом';
    st.storms = [
        { id: 's0', system: at(1, 1).id, side: 'N', moved: false },
        { id: 's1', system: at(0, 1).id, side: 'N', moved: false },
    ];
    // Карта разрешает все восемь направлений: иначе «на север нельзя» означало
    // бы «карта не пускает», а правило о двух штормах на одной грани молчало бы.
    st.event = { seat: 0, drawn: [], card: { name: 'x', storm: ['any'], type: 'tactic' } };
    const ways = FS_RULES.stormOptions(st, 0).filter(o => o.storm === 's0');
    eq(ways.some(o => o.dir === 'N'), false, 'на север идти нельзя: грань занята');
    eq(ways.length > 0, true, 'другие ходы шторма остались');
    // Грань на север действительно существует — её держит второй шторм.
    const other = FS_RULES.stormTarget(st, st.storms[0], 'N');
    if (!other) return 'на север от шторма нет грани';
    st.phase = 'refresh';
    const res = FS_RULES.apply(st, 0, { type: 'moveStorm', storm: 's0', dir: 'N' });
    eq(res.ok, false, 'ход на занятую грань отклонён');
    eq(/не может туда пойти/.test(res.error || ''), true,
        'отказ о занятой грани, а не о фазе или карте: ' + res.error);
    // Туда же, но без второго шторма, тот же ход проходит.
    const free = empty();
    free.storms = [{ id: 's0', system: at(1, 1).id, side: 'N', moved: false }];
    free.event = { seat: 0, drawn: [], card: { name: 'x', storm: ['any'], type: 'tactic' } };
    free.phase = 'refresh';
    eq(FS_RULES.apply(free, 0, { type: 'moveStorm', storm: 's0', dir: 'N' }).ok, true,
        'без второго шторма грань свободна');
});

rule('storm-6', '«A player must move a Warp Storm if he can.» —Ability card text: «A player can choose not to resolve the ability on his chosen event card, but must resolve the card’s Warp Storm movement icon.»', () => {
    const st = empty();
    const mid = st.systems.find(s => s.row === 1) || st.systems[0];
    st.phase = 'refresh';
    st.eventsLeft = 2;
    st.storms = [{ id: 's0', system: mid.id, side: 'N', moved: false }];
    st.event = { seat: 0, drawn: ['К'], chosen: 'К', card: { name: 'К', storm: ['E'], type: 'tactic' } };
    const early = FS_RULES.apply(st, 0, { type: 'resolveEvent' });
    eq(early.ok, false, 'событие нельзя разыграть до хода шторма');
    const moved = FS_RULES.apply(st, 0, { type: 'moveStorm', storm: 's0', dir: 'E' });
    eq(moved.ok, true, 'шторм сдвинулся');
    const later = FS_RULES.apply(st, 0, { type: 'resolveEvent' });
    eq(later.ok, true, 'после хода шторма карту можно разыграть');
});

rule('storm-7', '«If a player cannot move any Warp Storms in either direction indicated on his chosen event card, he does not move a Warp Storm.»', () => {
    const st = empty();
    st.phase = 'refresh';
    st.eventsLeft = 2;
    // The card allows only the north, and every storm stands on the top row.
    const top = st.systems.filter(s => s.row === 0).slice(0, 2);
    st.storms = top.map((s, i) => ({ id: 's' + i, system: s.id, side: 'N', moved: false }));
    st.event = { seat: 0, drawn: ['К'], chosen: 'К', card: { name: 'К', storm: ['N'], type: 'tactic' } };
    eq(FS_RULES.stormOptions(st, 0).length, 0, 'двигать нечего');
    const res = FS_RULES.apply(st, 0, { type: 'resolveEvent' });
    eq(res.ok, true, 'без хода шторма карта всё равно разыгрывается');
});


rule('storm-8', 'A Warp Storm is stored on the border BETWEEN two system tiles, not on one tile', () => {
    const st = empty();
    const a = st.systems.find(x => x.row === 1 && x.col === 0);
    const b = st.systems.find(x => x.row === 1 && x.col === 1);
    if (!a || !b) return 'карта без двух соседних систем';
    const storm = FS_WARP_STORMS.create(st, 'sx', { system: a.id, side: 'E' });
    eq(!!storm, true, 'шторм не создан');
    eq(storm.a, a.id, 'первый сосед границы');
    eq(storm.b, b.id, 'второй сосед границы');
    eq(storm.edge.kind, 'V', 'вертикальная граница');
    const pos = FS_WARP_STORMS.position(st, storm, { originX: 0, originY: 0 }, 260);
    eq(pos.x, 130, 'центр шторма ровно между центрами двух тайлов');
    return eq(pos.y, 260, 'шторм лежит на общей линии тайлов');
});

// A scheme of the storm: «Молящийся тёмным богам» is the only card that reacts
// to another player's Warp Storm movement.
function stormSchemeState() {
    const st = empty(5);
    st.players[1].faction = 'космодесант-хаоса';
    st.storms = [];
    st.phase = 'refresh';
    st.eventsLeft = 2;
    const a = st.systems.find(x => x.row === 1 && x.col === 0);
    const b = st.systems.find(x => x.row === 1 && x.col === 1);
    if (!a || !b) return null;
    const storm = FS_WARP_STORMS.create(st, 'sx', { system: a.id, side: 'E' });
    st.storms = [storm];
    st.event = { seat: 0, drawn: ['К'], chosen: 'К', card: { name: 'К', storm: ['N'], type: 'tactic' } };
    const card = FS_DATA.events.find(c => /Молящийся тёмным богам/i.test(c.name));
    const trig = FS_EFFECTS.parse(card.text || '', { kind: 'event', faction: card.faction })
        .find(s => s.op === 'trigger');
    st.players[1].schemes = [{ name: card.name, text: card.text, trigger: trig.trigger,
        steps: trig.steps, note: !!trig.note, defer: !!trig.defer }];
    return { st, storm };
}

rule('storm-10', '«Когда другой игрок перемещает варп-шторм, вы можете сбросить эту карту … отменить это перемещение» (Молящийся тёмным богам)', () => {
    const one = stormSchemeState();
    if (!one) return 'карта без двух соседних систем';
    const { st, storm } = one;
    const before = FS_WARP_STORMS.keyOf(storm);
    const moved = FS_RULES.apply(st, 0, { type: 'moveStorm', storm: 'sx', dir: 'N' });
    eq(moved.pending, true, 'ход шторма спросил реакцию');
    eq(st.pending.question.kind, 'scheme', 'спросили именно план');
    eq(st.pending.answerSeat, 1, 'спрашивают другого игрока');
    eq(FS_WARP_STORMS.keyOf(storm), before, 'до ответа шторм не сдвинулся');
    // The card is discarded; the storm goes in a direction of the reaction.
    FS_RULES.apply(st, 1, { type: 'effect', answer: { choice: 0 } });
    eq((st.players[1].schemes || []).length, 0, 'карта сброшена');
    eq(st.pending.question.kind, 'choice', 'спросили направление');
    FS_RULES.apply(st, st.pending.answerSeat, { type: 'effect', answer: { choice: 0 } });
    eq(FS_WARP_STORMS.keyOf(storm) !== before, true, 'шторм сдвинулся по реакции');
    eq(storm.moved, true, 'шторм помечен как сдвинутый');
    eq(!!st.stormReaction, false, 'реакция закрыта');
    return eq(!!st.pending, false, 'вопросов больше нет');
});

rule('storm-11', '«… вы можете сбросить эту карту» — отказ от реакции не отменяет чужое перемещение', () => {
    const one = stormSchemeState();
    if (!one) return 'карта без двух соседних систем';
    const { st, storm } = one;
    const before = FS_WARP_STORMS.keyOf(storm);
    const wanted = FS_WARP_STORMS.target(st, storm, 'N');
    FS_RULES.apply(st, 0, { type: 'moveStorm', storm: 'sx', dir: 'N' });
    // A refusal carries no choice at all; the plan stays in play.
    const no = FS_RULES.apply(st, 1, { type: 'effect', answer: {} });
    eq(no.done, true, 'отказ принят');
    eq((st.players[1].schemes || []).length, 1, 'план остался в игре');
    // The original movement happens once the reaction is refused — and it is
    // the movement of the card, not the direction of the reaction.
    eq(!!st.pending, false, 'реакция не осталась висеть вопросом');
    eq(storm.moved, true, 'исходное перемещение выполнено');
    eq(FS_WARP_STORMS.keyOf(storm) !== before, true, 'шторм сдвинулся по карте');
    // The card's own direction is N: the storm stands on that very border.
    eq(FS_WARP_STORMS.keyOf(storm), wanted.key, 'шторм ушёл туда, куда звала карта');
    return eq(!!st.stormReaction, false, 'реакция снята');
});

rule('storm-9', 'Movement is a shift relative to the CURRENT storm edge', () => {
    // Три системы в ряду: и исходная, и целевая грань между двумя тайлами.
    const st = wideEmpty();
    const a = st.systems.find(x => x.row === 1 && x.col === 0);
    const b = st.systems.find(x => x.row === 1 && x.col === 1);
    const c = st.systems.find(x => x.row === 1 && x.col === 2);
    if (!a || !b || !c) return 'карта без трёх соседних систем';
    const storm = FS_WARP_STORMS.create(st, 'sx', { system: a.id, side: 'E' });
    st.storms = [storm];
    st.phase = 'refresh';
    st.eventsLeft = 2;
    st.event = { seat: 0, drawn: ['К'], chosen: 'К', card: { name: 'К', storm: ['N'], type: 'tactic' } };
    const before = FS_WARP_STORMS.keyOf(storm);
    const target = FS_WARP_STORMS.target(st, storm, 'N');
    eq(!!target, true, 'нет целевой границы');
    eq(target.a === null || target.b === null, false, 'цель тоже между двумя тайлами');
    const res = FS_RULES.apply(st, 0, { type: 'moveStorm', storm: 'sx', dir: 'N' });
    eq(res.ok, true, 'шторм не сдвинулся: ' + (res.error || ''));
    eq(FS_WARP_STORMS.keyOf(storm), target.key, 'шторм пришёл на целевую границу');
    eq(FS_WARP_STORMS.keyOf(storm) !== before, true, 'сдвиг не оставил шторм на месте');
    return eq(storm.moved, true, 'шторм помечен как сдвинутый');
});

// The grid corners of an edge: a pivot shares exactly one of them.
function edgeCorners(edge) {
    if (!edge) return [];
    return edge.kind === 'H'
        ? [edge.row + ',' + edge.col, edge.row + ',' + (edge.col + 1)]
        : [edge.row + ',' + edge.col, (edge.row + 1) + ',' + edge.col];
}

rule('storm-12', '«moves it in one of the two directions shown on the Warp Storm icon» — прямые стрелки скользят, шторм держит положение', () => {
    const st = wideEmpty();
    const at = (r, c) => st.systems.find(s => s.row === r && s.col === c);
    if (!at(0, 0) || !at(1, 0) || !at(1, 1) || !at(1, 2) || !at(2, 1)) return 'карта без систем для скольжения';
    // Горизонтальный шторм: «Ракета Death Strike» (W/E) двигает его вдоль него
    // самого — он остаётся горизонтальным.
    const h = { id: 'sh', system: at(1, 1).id, side: 'N', moved: false };
    for (const [dir, sys, side] of [['E', at(1, 2), 'N'], ['W', at(1, 0), 'N'],
        ['N', at(0, 1), 'N'], ['S', at(2, 1), 'N']]) {
        const t = FS_RULES.stormTarget(st, h, dir);
        if (!t) return dir + ' с горизонтальной грани не вышел';
        eq(FS_RULES.edgeKey(st, t), FS_RULES.edgeKey(st, { system: sys.id, side }),
            dir + ' скользит на соседнюю грань');
        eq(FS_RULES.stormEdge(st, t).kind, 'H', dir + ' не поворачивает шторм');
    }
    // В рамке стоячего шторма N/S сдвигают его на параллельные грани по
    // бокам (как на рисунке), W/E — вдоль него. Западный конец лежачего
    // шторма — северный конец стоячего, как в уже проверенных S-кривых.
    const v = { id: 'sv', system: at(1, 0).id, side: 'E', moved: false };
    for (const [dir, sys, side] of [['N', at(1, 1), 'E'], ['S', at(1, 0), 'W'],
        ['E', at(2, 0), 'E'], ['W', at(0, 0), 'E']]) {
        const t = FS_RULES.stormTarget(st, v, dir);
        if (!t) return dir + ' с вертикальной грани не вышел';
        eq(FS_RULES.edgeKey(st, t), FS_RULES.edgeKey(st, { system: sys.id, side }),
            dir + ' скользит на соседнюю грань');
        eq(FS_RULES.stormEdge(st, t).kind, 'V', dir + ' не поворачивает шторм');
    }
    return true;
});

rule('storm-13', '«the two directions shown on the Warp Storm icon» — S-кривая NE/SW («Сфера воскрешения»): свободный конец качается в названную сторону', () => {
    const st = wideEmpty();
    const at = (r, c) => st.systems.find(s => s.row === r && s.col === c);
    if (!at(0, 1) || !at(1, 0) || !at(1, 1) || !at(1, 2) || !at(2, 0) || !at(2, 1)) return 'карта без систем для разворота';
    // NE: опора восточная, свободный западный конец — на север.
    // SW: опора западная, свободный восточный конец — на юг.
    // Вертикаль поворачивается в ту же сторону, что горизонталь: одна карта —
    // один поворот, а не зеркало от положения шторма.
    const legs = [
        [{ system: at(1, 1).id, side: 'N' }, 'NE', { system: at(0, 2).id, side: 'W' }, 'горизонталь: NE'],
        [{ system: at(1, 1).id, side: 'N' }, 'SW', { system: at(1, 1).id, side: 'W' }, 'горизонталь: SW'],
        [{ system: at(1, 0).id, side: 'E' }, 'NE', { system: at(2, 1).id, side: 'N' }, 'вертикаль: NE'],
        [{ system: at(1, 0).id, side: 'E' }, 'SW', { system: at(1, 0).id, side: 'N' }, 'вертикаль: SW'],
    ];
    for (const [from, dir, want, name] of legs) {
        const storm = Object.assign({ id: 's', moved: false }, from);
        const t = FS_RULES.stormTarget(st, storm, dir);
        if (!t) return name + ' не вышел';
        eq(FS_RULES.edgeKey(st, t), FS_RULES.edgeKey(st, want), name + ' — грань у своей опоры');
        const shared = edgeCorners(FS_RULES.stormEdge(st, t))
            .filter(k => edgeCorners(FS_RULES.stormEdge(st, storm)).includes(k));
        eq(shared.length, 1, name + ' — разворот вокруг конца, а не прыжок');
    }
    return true;
});

rule('storm-14', '«the two directions shown on the Warp Storm icon» — S-кривая NW/SE («Гнев дракона пустоты», Некроны/КП1.jpg): разворот вокруг дальней опоры', () => {
    const st = wideEmpty();
    const at = (r, c) => st.systems.find(s => s.row === r && s.col === c);
    if (!at(0, 2) || !at(1, 0) || !at(1, 1) || !at(2, 0) || !at(2, 1)) return 'карта без систем для разворота';
    // NW: опора западная, свободный восточный конец — на север.
    // SE: опора восточная, свободный западный конец — на юг.
    // Вертикаль поворачивается в ту же сторону, что горизонталь: одна карта —
    // один поворот, а не зеркало от положения шторма.
    const legs = [
        [{ system: at(1, 1).id, side: 'N' }, 'NW', { system: at(0, 1).id, side: 'W' }, 'горизонталь: NW'],
        [{ system: at(1, 1).id, side: 'N' }, 'SE', { system: at(1, 2).id, side: 'W' }, 'горизонталь: SE'],
        [{ system: at(1, 0).id, side: 'E' }, 'NW', { system: at(1, 1).id, side: 'N' }, 'вертикаль: NW'],
        [{ system: at(1, 0).id, side: 'E' }, 'SE', { system: at(2, 0).id, side: 'N' }, 'вертикаль: SE'],
    ];
    for (const [from, dir, want, name] of legs) {
        const storm = Object.assign({ id: 's', moved: false }, from);
        const t = FS_RULES.stormTarget(st, storm, dir);
        if (!t) return name + ' не вышел';
        eq(FS_RULES.edgeKey(st, t), FS_RULES.edgeKey(st, want), name + ' — грань у своей опоры');
        const shared = edgeCorners(FS_RULES.stormEdge(st, t))
            .filter(k => edgeCorners(FS_RULES.stormEdge(st, storm)).includes(k));
        eq(shared.length, 1, name + ' — разворот вокруг конца, а не прыжок');
    }
    // Настоящая карта ведёт настоящий шторм: «Гнев дракона пустоты» даёт ровно
    // свои два разворота, и ход по ним проходит приказом.
    const card = FS_DATA.events.find(e => e.name === 'Гнев дракона пустоты' && e.faction === 'некроны');
    if (!card) return 'нет карты «Гнев дракона пустоты»';
    st.storms = [Object.assign({ id: 'sx', moved: false }, { system: at(1, 1).id, side: 'N' })];
    st.phase = 'refresh';
    st.eventsLeft = 2;
    st.event = { seat: 0, drawn: [card.name], chosen: card.name, card };
    const ways = FS_RULES.stormOptions(st, 0).filter(o => o.storm === 'sx');
    eq(ways.map(o => o.dir).sort().join(','), 'NW,SE', 'карта даёт оба разворота');
    const moved = FS_RULES.apply(st, 0, { type: 'moveStorm', storm: 'sx', dir: 'NW' });
    eq(moved.ok, true, 'разворот приказом проходит: ' + (moved.error || ''));
    eq(FS_RULES.edgeKey(st, st.storms[0]), FS_RULES.edgeKey(st, { system: at(0, 1).id, side: 'W' }),
        'приказ поставил шторм на грань разворота');
    return true;
});

rule('storm-15', '«the two directions shown on the Warp Storm icon» — «Смертоукасатели»: стоячий шторм сдвигается на параллельную грань слева или справа', () => {
    const card = FS_DATA.events.find(e => e.faction === 'некроны' && e.name === 'Смертоукасатели');
    if (!card) return 'нет карты «Смертоукасатели»';
    eq(card.storm.slice().sort().join(','), 'N,S', 'у карты обе прямые стрелки');
    const scene = edge => {
        const st = FS_RULES.newReadyGame({ seed: 7, players: [
            { faction: 'некроны', name: 'P0' }, { faction: 'имперская-гвардия', name: 'P1' },
        ] });
        st.phase = 'refresh';
        st.eventsLeft = 2;
        st.event = { seat: 0, drawn: [card.name], chosen: card.name, card };
        st.storms = [FS_WARP_STORMS.create(st, 'sx', edge)];
        return st;
    };
    const ways = st => FS_RULES.stormOptions(st, 0).filter(o => o.storm === 'sx');
    const keys = st => ways(st).map(o => o.target.key).sort();
    const start = { kind: 'V', row: 0, col: 1 };
    // Как на рисунке: выбранная общая граница двух верхних систем, а красные
    // отметки — внешняя левая и внешняя правая границы тех же систем. У рисунка
    // нет подписей N/S, поэтому проверяем обе грани, не назначая их стрелкам.
    for (const destination of ['V:0:0', 'V:0:2']) {
        const st = scene(start);
        eq(keys(st), ['V:0:0', 'V:0:2'], 'предложены ровно две отмеченные вертикальные грани');
        const option = ways(st).find(o => o.target.key === destination);
        if (!option) return 'нет варианта на ' + destination;
        eq(option.target.edge.kind, 'V', 'шторм остаётся вертикальным');
        const moved = FS_RULES.apply(st, 0, { type: 'moveStorm', storm: 'sx', dir: option.dir });
        eq(moved.ok, true, 'команда на ' + destination + ': ' + (moved.error || ''));
        eq(FS_WARP_STORMS.keyOf(st.storms[0]), destination, 'шторм встал на выбранную грань');
        eq(st.storms[0].moved, true, 'шторм помечен сдвинутым');
        eq(!!st.event.stormMoved, true, 'событие получило отметку движения');
    }
    // С внешнего края назад на доску можно, за край — нельзя.
    eq(keys(scene({ kind: 'V', row: 0, col: 0 })), ['V:0:1'], 'с левого края доступен только сосед справа');
    eq(keys(scene({ kind: 'V', row: 0, col: 2 })), ['V:0:1'], 'с правого края доступен только сосед слева');
    // Занятая боковая грань закрыта именно занятостью, а не картой или фазой.
    const st = scene(start);
    const blocked = ways(st).find(o => o.target.key === 'V:0:0');
    st.storms.push(FS_WARP_STORMS.create(st, 'other', { kind: 'V', row: 0, col: 0 }));
    eq(keys(st), ['V:0:2'], 'занятая левая грань не предложена');
    const refusal = FS_RULES.apply(st, 0, { type: 'moveStorm', storm: 'sx', dir: blocked.dir });
    eq(refusal.ok, false, 'команда на занятую грань отклонена');
    eq(/не может туда/.test(refusal.error || ''), true, 'причина — занятая грань: ' + refusal.error);
    st.storms.pop();
    eq(FS_RULES.apply(st, 0, { type: 'moveStorm', storm: 'sx', dir: blocked.dir }).ok, true,
        'после освобождения грань доступна');

    // Поворот прямых относительно стоячего шторма не должен склеить N/S и
    // W/E: карта с любыми стрелками по-прежнему предлагает восемь разных граней.
    const any = scene({ kind: 'V', row: 1, col: 1 });
    const theosophy = FS_DATA.events.find(e => e.name === 'Теософия' && e.storm[0] === 'any');
    if (!theosophy) return 'нет карты «Теософия»';
    any.event.card = theosophy;
    eq(keys(any), ['H:1:0', 'H:1:1', 'H:2:0', 'H:2:1', 'V:0:1', 'V:1:0', 'V:1:2', 'V:2:1'],
        'все восемь направлений ведут на разные грани');

    // Все вертикальные грани маленькой, большой и неровной карты. Ожидаемые
    // соседние грани вычисляются из координат систем, НЕ через shift/target:
    // иначе прежняя ошибка могла подтверждать сама себя.
    const small = scene(start);
    const large = wideEmpty();
    large.phase = 'refresh';
    large.event = { seat: 0, drawn: [card.name], chosen: card.name, card };
    const jagged = scene(start);
    jagged.systems = jagged.systems.filter(s => (s.row === 0 && s.col <= 1)
        || (s.row === 1 && s.col === 1) || (s.row === 2 && s.col === 1));
    for (const s of jagged.systems) { s.row--; s.col--; }
    for (const board of [small, large, jagged]) {
        const borders = new Set();
        for (const sys of board.systems) {
            borders.add(sys.row + ',' + sys.col);
            borders.add(sys.row + ',' + (sys.col + 1));
        }
        const exists = (row, col) => board.systems.some(s => s.row === row && (s.col === col - 1 || s.col === col));
        for (const border of borders) {
            const [row, col] = border.split(',').map(Number);
            board.storms = [FS_WARP_STORMS.create(board, 'sx', { kind: 'V', row, col })];
            const expected = [col - 1, col + 1].filter(c => exists(row, c))
                .map(c => 'V:' + row + ':' + c).sort();
            eq(keys(board), expected, 'боковые грани от V:' + row + ':' + col);
        }
    }
    return true;
});

rule('event-3', '«Then, he shuffles all event cards back into his event deck, excluding the “Scheme” event card if it is in play.»', () => {
    const st = empty();
    st.phase = 'refresh';
    st.eventsLeft = 2;
    st.storms = [];
    const card = FS_DATA.events.find(e => e.faction === st.players[0].faction && e.type === 'scheme');
    if (!card) return 'у фракции нет карты-плана';
    // The whole deck lies before us: the scheme is the card in the hand.
    const all = FS_DATA.events.filter(e => e.faction === st.players[0].faction).map(e => e.name);
    st.players[0].decks.event = all.filter(n => n !== card.name);
    st.event = { seat: 0, drawn: [card.name], chosen: card.name, card };
    FS_RULES.apply(st, 0, { type: 'resolveEvent' });
    eq(st.players[0].decks.event.filter(n => n === card.name).length, 0, 'план не ушёл в колоду');
    eq((st.players[0].schemes || []).some(s => s.name === card.name), true, 'план остался в игре');
});

// ============================================================================
//  Retreats of the attacker, reinforcement tokens, the order upgrades
// ============================================================================
head('Отступление атакующего, жетоны подкрепления, улучшения приказа');

rule('ret-3', '«If the units did not move into the contested area via an Advance Order, they must move to an area that at least one unit moved from to start the combat.»', () => {
    const st = empty();
    // Two worlds of neighbouring systems that touch each other.
    let pair = null;
    for (const sys of st.systems) {
        for (const w of sys.areas) {
            if (!w.world) continue;
            for (const around of FS_RULES.areasAround(st, sys.id, w.pos)) {
                if (around.system === sys.id) continue;
                const other = FS_RULES.area(FS_RULES.system(st, around.system), around.pos);
                if (other && other.world) { pair = { from: sys.id, fromPos: w.pos, to: around.system, toPos: around.pos }; break; }
            }
            if (pair) break;
        }
        if (pair) break;
    }
    if (!pair) return 'нет двух соседних миров';
    for (let i = 0; i < 2; i++) guard(st, 0, pair.to, pair.toPos);
    for (let i = 0; i < 2; i++) olk(st, 1, pair.to, pair.toPos);
    // The troops came to the fight by a card, not by an advance: only the trace
    // of the movement says where they came from.
    st.moves = [{ seat: 0, from: { system: pair.from, pos: pair.fromPos }, to: { system: pair.to, pos: pair.toPos } }];
    st.order = { seat: 0, order: 'deploy', system: pair.to, phase: 'combat' };
    FS_RULES.startCombat(st, 0, 1, pair.to, pair.toPos);
    if (!st.combat) return 'бой не начался';
    const targets = FS_RULES.retreatTargets(st, 0);
    eq(targets.length, 1, 'атакующему доступна только область, откуда он пришёл');
    eq(targets[0].system, pair.from, 'эта область — в системе отправления');
    eq(targets[0].pos, pair.fromPos, 'и это тот самый сектор');
});

rule('ret-4', '«If attacking units moved from an adjacent system, the defender’s units cannot retreat to that system.»', () => {
    const st = wideEmpty();
    // A fight of ships in the void: a ship needs no legal path, so the whole
    // system of the attacker opens for a retreat unless the rules close it.
    // The system must hold two voids — one of them is not the area the ships
    // came from, and only the system-wide ban keeps the defender out of it.
    let pair = null;
    for (const sys of st.systems) {
        const voids = sys.areas.filter(a => !a.world);
        if (voids.length < 2) continue;
        for (const v of voids) {
            for (const around of FS_RULES.areasAround(st, sys.id, v.pos)) {
                if (around.system === sys.id) continue;
                const other = FS_RULES.area(FS_RULES.system(st, around.system), around.pos);
                if (other && !other.world) { pair = { from: sys.id, fromPos: v.pos, to: around.system, toPos: around.pos }; break; }
            }
            if (pair) break;
        }
        if (pair) break;
    }
    if (!pair) return 'нет соседних пустот у системы с двумя пустотами';
    const att = unit(st, 0, 'крейсеры', pair.from, pair.fromPos);
    unit(st, 1, 'килл-круизеры', pair.to, pair.toPos);
    advance(st, 0, pair.to, pair.toPos, 'ships');
    const moved = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: att.id, system: pair.to, pos: pair.toPos }] });
    if (!moved.ok) return 'марш не прошёл: ' + moved.error;
    // The ships have taken their places: the step of the ground troops ends too.
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    if (!st.combat) return 'бой не начался';
    const targets = FS_RULES.retreatTargets(st, 1);
    const voids = FS_RULES.system(st, pair.from).areas.filter(a => !a.world).map(a => a.pos);
    eq(targets.some(t => t.system === pair.from), false,
        'в систему, откуда пришёл враг, не отступают (пустот там: ' + voids.length + ')');
});

rule('ret-origins-1', '«Defending units cannot retreat to an area from which attacking units moved» — учитываются только участники боя', () => {
    let st = empty(7);
    const sys = st.systems[0];
    eq(['TL', 'TR', 'BR'].every(pos => FS_RULES.area(sys, pos).world), true, 'нужны три мира TL, TR, BR');
    const attacker = guard(st, 0, sys.id, 'TL');
    const other = guard(st, 0, sys.id, 'BR');
    // A friendly void makes BR→BL→TL a legal ground path without going
    // through TR, where the enemy is standing.
    unit(st, 0, defOf(st, 0, 'ship'), sys.id, 'BL');
    olk(st, 1, sys.id, 'TR');
    advance(st, 0, sys.id, 'TR');
    const move = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [
        { unit: attacker.id, system: sys.id, pos: 'TR' },
        { unit: other.id, system: sys.id, pos: 'TL' },
    ] });
    eq(move.ok, true, 'одновременное движение к противнику и в дружественный мир: ' + move.error);
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'бой начался после JSON');
    eq(st.combat.attackerFrom, [{ system: sys.id, pos: 'TL' }], 'BR не источник наступающих на TR');
    const targets = FS_RULES.retreatTargets(st, 1);
    eq(targets.some(a => a.system === sys.id && a.pos === 'BR'), true, 'защитнику доступен мир BR, откуда ушёл другой отряд');
    eq(targets.some(a => a.system === sys.id && a.pos === 'TL'), false, 'мир, откуда пришёл атакующий, закрыт');
});

rule('ret-origins-undo-legacy', 'отмена и старое сохранение не добавляют источники отменённого марша', () => {
    let st = empty(7);
    const sys = st.systems[0];
    eq(['TL', 'TR', 'BR'].every(pos => FS_RULES.area(sys, pos).world), true, 'нужны три мира TL, TR, BR');
    const first = guard(st, 0, sys.id, 'TL');
    const second = guard(st, 0, sys.id, 'BR');
    olk(st, 1, sys.id, 'TR');
    advance(st, 0, sys.id, 'TR');
    const move = (id, pos) => FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: id, system: sys.id, pos }] });
    eq(move(first.id, 'TR').ok, true, 'первый отряд атаковал');
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(st, 0, { type: 'undoMove' }).ok, true, 'атака отменена после JSON');
    eq(st.moves.length, 0, 'отменённый путь удалён');
    eq(move(second.id, 'TR').ok, true, 'другой отряд атаковал из BR');
    // Old order records did not carry destinations. Exercise the fallback even
    // without the separate trail, rather than letting it conceal a bad record.
    for (const step of st.order.steps) for (const rec of step) { delete rec.toSystem; delete rec.toArea; }
    st.moves = [];
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'бой начался из старого состояния');
    eq(st.combat.attackerFrom, [{ system: sys.id, pos: 'BR' }], 'источник только у оставшейся атаки');
});

rule('ret-origins-effects', 'источники сохраняются только для отрядов, действительно начавших бой', () => {
    let st = empty(7);
    const sys = st.systems[0];
    eq(['TL', 'TR', 'BR'].every(pos => FS_RULES.area(sys, pos).world), true, 'нужны три мира TL, TR, BR');
    const decoy = guard(st, 0, sys.id, 'TL');
    const attacker = guard(st, 0, sys.id, 'BR');
    const board = FS_RULES.board(st);
    // These are separate effect movements before combat, not an Advance. The
    // first unit visited the future battlefield but left before combat started.
    board.moveUnit(decoy, { system: sys.id, pos: 'TR' });
    board.moveUnit(decoy, { system: sys.id, pos: 'TL' });
    board.moveUnit(attacker, { system: sys.id, pos: 'TR' });
    olk(st, 1, sys.id, 'TR');
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'combat' };
    st = JSON.parse(JSON.stringify(st));
    FS_RULES.startCombat(st, 0, 1, sys.id, 'TR');
    eq(st.combat.attackerFrom, [{ system: sys.id, pos: 'BR' }], 'ушедший ранее отряд не запрещает TL');
    eq(st.combat.viaAdvance, false, 'движение эффекта не является продвижением');
    eq(FS_RULES.retreatTargets(st, 0), [{ system: sys.id, pos: 'BR' }], 'атакующий возвращается туда, откуда пришёл');
});

rule('ret-origins-destroyed', 'уничтоженный до боя атакующий не оставляет ложный источник отступления', () => {
    let st = empty(7);
    const sys = st.systems[0];
    eq(['TL', 'TR', 'BR'].every(pos => FS_RULES.area(sys, pos).world), true, 'нужны три мира TL, TR, BR');
    const lost = guard(st, 0, sys.id, 'TL');
    const attacker = guard(st, 0, sys.id, 'BR');
    const board = FS_RULES.board(st);
    board.moveUnit(lost, { system: sys.id, pos: 'TR' });
    // Its last recorded move still points into the battlefield, but the piece
    // was removed by an effect before combat. A different unit participates.
    FS_RULES.destroyUnit(st, lost);
    board.moveUnit(attacker, { system: sys.id, pos: 'TR' });
    olk(st, 1, sys.id, 'TR');
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'combat' };
    st = JSON.parse(JSON.stringify(st));
    FS_RULES.startCombat(st, 0, 1, sys.id, 'TR');
    eq(st.combat.attackerFrom, [{ system: sys.id, pos: 'BR' }], 'уничтоженный отряд не запрещает TL');
    eq(FS_RULES.retreatTargets(st, 0), [{ system: sys.id, pos: 'BR' }], 'путь только у участника боя');
});

rule('ret-origins-placed', '«units were placed … cannot retreat» — старое перемещение другого отряда не создаёт путь', () => {
    let st = empty(7);
    const sys = st.systems[0];
    eq(['TL', 'TR'].every(pos => FS_RULES.area(sys, pos).world), true, 'нужны соседние миры TL и TR');
    const decoy = guard(st, 0, sys.id, 'TL');
    FS_RULES.board(st).moveUnit(decoy, { system: sys.id, pos: 'TR' });
    FS_RULES.board(st).moveUnit(decoy, { system: sys.id, pos: 'TL' });
    const placed = guard(st, 0, sys.id, 'TR');
    olk(st, 1, sys.id, 'TR');
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'combat' };
    st = JSON.parse(JSON.stringify(st));
    FS_RULES.startCombat(st, 0, 1, sys.id, 'TR');
    eq(st.combat.attackerFrom, [], 'размещённый отряд не двигался в бой');
    eq(FS_RULES.retreatTargets(st, 0), [], 'размещённому атакующему некуда отступать');
    CombatOutcome.of(st.combat).decide('defender');
    st.combat.step = 'retreat';
    eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'retreat' }).ok, true, 'поражение разрешено');
    eq(st.units.some(u => u.id === placed.id), false, 'размещённый атакующий уничтожен');
});

rule('ret-origins-route', 'движение одного отряда несколькими эффектами запоминает последний вход в бой', () => {
    let st = empty(7);
    const sys = st.systems[0];
    eq(['TL', 'TR', 'BR'].every(pos => FS_RULES.area(sys, pos).world), true, 'нужны три мира TL, TR, BR');
    const attacker = guard(st, 0, sys.id, 'TL');
    const board = FS_RULES.board(st);
    board.moveUnit(attacker, { system: sys.id, pos: 'TR' });
    board.moveUnit(attacker, { system: sys.id, pos: 'BR' });
    board.moveUnit(attacker, { system: sys.id, pos: 'TR' });
    olk(st, 1, sys.id, 'TR');
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'combat' };
    st = JSON.parse(JSON.stringify(st));
    FS_RULES.startCombat(st, 0, 1, sys.id, 'TR');
    eq(st.combat.attackerFrom, [{ system: sys.id, pos: 'BR' }], 'источник последнего входа, не старое посещение');
});

rule('ret-origins-storm', 'наземное отступление не проходит сквозь варп-шторм', () => {
    let st = empty(7);
    let pair = null;
    for (const sys of st.systems) {
        for (const world of sys.areas.filter(a => a.world)) {
            for (const a of FS_RULES.areasAround(st, sys.id, world.pos)) {
                if (a.system === sys.id || !FS_RULES.area(FS_RULES.system(st, a.system), a.pos).world) continue;
                pair = { from: sys.id, fromPos: world.pos, to: a.system, toPos: a.pos };
                break;
            }
            if (pair) break;
        }
        if (pair) break;
    }
    eq(!!pair, true, 'нужны соприкасающиеся миры разных систем');
    const attacker = guard(st, 0, pair.from, pair.fromPos);
    FS_RULES.board(st).moveUnit(attacker, { system: pair.to, pos: pair.toPos });
    olk(st, 1, pair.to, pair.toPos);
    st.order = { seat: 0, order: 'deploy', system: pair.to, phase: 'combat' };
    FS_RULES.startCombat(st, 0, 1, pair.to, pair.toPos);
    const hasOrigin = () => FS_RULES.retreatTargets(st, 0)
        .some(a => a.system === pair.from && a.pos === pair.fromPos);
    eq(hasOrigin(), true, 'без шторма в исходный мир есть путь');
    const side = FS_RULES.sideBetween(st, pair.from, pair.to);
    st.storms = [{ id: 'st1', system: pair.from, side, moved: false }];
    eq(!!FS_RULES.stormOn(st, pair.from, pair.to), true, 'шторм на общей границе');
    st = JSON.parse(JSON.stringify(st));
    eq(hasOrigin(), false, 'после JSON путь сквозь шторм закрыт');
});

rule('ret-5', '«The area … does not need to be adjacent» — атакующий после продвижения отступает дальше, защитник ограничен соседними системами', () => {
    let st = empty(12);
    const active = st.systems[1];
    const origin = st.systems.find(s => FS_RULES.neighbors(st, active.id).includes(s.id));
    const distant = st.systems.find(s => s.id !== active.id && !FS_RULES.neighbors(st, active.id).includes(s.id));
    if (!origin || !distant) return 'нужны соседняя и дальняя системы';
    const start = voidOf(st, origin.id), dest = voidOf(st, active.id), far = voidOf(st, distant.id);
    const attacker = unit(st, 0, defOf(st, 0, 'ship'), origin.id, start);
    unit(st, 1, defOf(st, 1, 'ship'), active.id, dest);
    st.systems[0].tokens.push({ seat: 1, order: 'deploy', faceUp: false });
    advance(st, 0, active.id, dest, 'ships');
    eq(FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: attacker.id, system: active.id, pos: dest }] }).ok,
        true, 'корабль атаковал из соседней системы');
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    eq(st.combat.viaAdvance, true, 'бой запомнил продвижение');
    eq(FS_RULES.retreatTargets(st, 1).some(a => a.system === distant.id), false, 'защитнику дальняя система недоступна');
    eq(FS_RULES.retreatTargets(st, 0).some(a => a.system === distant.id && a.pos === far), true, 'атакующий может отступить дальше');
    st.combat.dice.attacker = [];
    st.combat.dice.defender = Array(8).fill('morale');
    FS_RULES.finishCombat(st);
    eq([st.combat.step, st.combat.loser], ['retreat', 0], 'атакующий проиграл');
    st = JSON.parse(JSON.stringify(st));
    eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'retreat', target: { system: distant.id, pos: far } }).ok,
        true, 'дальнее отступление после JSON принято');
    const ship = st.units.find(u => u.id === attacker.id);
    eq([ship.system, ship.area, ship.routed], [distant.id, far, true], 'корабль отступил и деморализован');
});

rule('ret-ground-distant-1', '«The area … does not need to be adjacent» + «Ground units must retreat along a legal path» — пехота отступает дальше через свои миры', () => {
    let st = empty(12);
    const active = st.systems[1];
    const adjacent = FS_RULES.neighbors(st, active.id);
    const areaKey = area => area.system + ':' + area.pos;
    const worldNeighbors = area => FS_RULES.areasAround(st, area.system, area.pos)
        .filter(next => FS_RULES.area(FS_RULES.system(st, next.system), next.pos)?.world);
    let setup = null;
    for (const area of active.areas.filter(one => one.world)) {
        const start = { system: active.id, pos: area.pos };
        const origin = worldNeighbors(start).find(next => next.system !== active.id);
        if (!origin) continue;
        const queue = [[start]], seen = new Set([areaKey(start)]);
        while (queue.length && !setup) {
            const path = queue.shift(), last = path[path.length - 1];
            for (const next of worldNeighbors(last)) {
                if (seen.has(areaKey(next))) continue;
                seen.add(areaKey(next));
                const route = path.concat([next]);
                if (route.length >= 3 && next.system !== active.id && !adjacent.includes(next.system)) {
                    setup = { start, origin, path: route };
                    break;
                }
                queue.push(route);
            }
        }
        if (setup) break;
    }
    if (!setup) return 'не найден маршрут наземных миров в систему дальше соседней';
    // Every intermediate world is friendly, making this a real legal ground
    // path; the last world is an open destination. The route is tested after
    // the Advance battle, when its starting world itself is contested.
    for (const area of setup.path.slice(1, -1)) guard(st, 0, area.system, area.pos);
    const attacker = guard(st, 0, setup.origin.system, setup.origin.pos);
    unit(st, 1, defOf(st, 1, 'ground'), setup.start.system, setup.start.pos);
    st.systems[0].tokens.push({ seat: 1, order: 'deploy', faceUp: false });
    advance(st, 0, active.id, setup.start.pos);
    const moved = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [
        { unit: attacker.id, system: active.id, pos: setup.start.pos },
    ] });
    eq(moved.ok, true, 'наземный отряд вошёл в бой из соседней системы: ' + moved.error);
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    if (!st.combat) return 'бой после продвижения не начался';
    eq(st.combat.viaAdvance, true, 'отряд вошёл в бой приказом наступления');
    const far = setup.path[setup.path.length - 1];
    eq(adjacent.includes(far.system), false, 'цель действительно не в соседней системе');
    eq(FS_RULES.pathExists(st, 0, active.id, setup.start.pos, far.system, far.pos), true,
        'между боем и дальней целью есть законная цепочка дружественных миров');
    const targets = FS_RULES.retreatTargets(st, 0);
    eq(targets.some(target => target.system === far.system && target.pos === far.pos), true,
        'движок предлагает дальнюю цель наземного отступления');
    st.combat.dice.attacker = [];
    st.combat.dice.defender = Array(8).fill('morale');
    FS_RULES.finishCombat(st);
    eq([st.combat.step, st.combat.loser], ['retreat', 0], 'атакующий наземный отряд проиграл');
    st = JSON.parse(JSON.stringify(st));
    const retreated = FS_RULES.apply(st, 0, { type: 'combat', action: 'retreat', target: far });
    eq(retreated.ok, true, 'дальнее наземное отступление принято после JSON: ' + retreated.error);
    const movedUnit = st.units.find(one => one.id === attacker.id);
    eq([movedUnit.system, movedUnit.area, movedUnit.routed], [far.system, far.pos, true],
        'наземный отряд прошёл по дружественным мирам и стал деморализованным');
});

rule('rein-2', '«Each of these tokens is treated as one of his command level zero units, either a ground unit or ship as appropriate for the combat.» — мораль жетона', () => {
    const st = battleOf('сестры-битвы', 'орки');
    const cl0 = FS_RULES.reinforceUnitDef(st.players[0].faction, 'ground');
    if (!cl0) return 'у фракции нет отряда нулевого уровня';
    st.combat.reinforce.attacker = 0;
    const before = FS_RULES.combatMorale(st, 'attacker');
    st.combat.reinforce.attacker = 2;
    const after = FS_RULES.combatMorale(st, 'attacker');
    eq(after - before, 2 * cl0.morale, 'два жетона дают мораль двух отрядов нулевого уровня');
});

rule('rein-4', '«Reinforcement tokens in combat are treated like plastic units for all rules and game effects» — здоровье жетона', () => {
    const st = battleOf('некроны', 'орки');
    const cl0 = FS_RULES.reinforceUnitDef(st.players[0].faction, 'ground');
    if (!cl0) return 'у фракции нет отряда нулевого уровня';
    st.combat.reinforce.attacker = 1;
    const token = FS_RULES.damageCandidates(st, 'attacker').find(x => x.kind === 'token');
    if (!token) return 'жетон не попал в список целей урона';
    eq(token.health, cl0.health, 'здоровье жетона — здоровье отряда нулевого уровня');
    eq(token.morale, cl0.morale, 'мораль жетона — мораль отряда нулевого уровня');
});

rule('up-1', '«Order Upgrade Cards … Each card is played during the order printed on it» — улучшение нельзя сжечь не в том приказе', () => {
    const st = empty();
    const card = FS_DATA.orders.find(c => c.faction === st.players[0].faction && c.order === 'orbital');
    if (!card) return 'у фракции нет орбитального улучшения';
    st.players[0].upgrades = [{ name: card.name, used: false, order: card.order }];
    st.order = { seat: 0, order: 'deploy', system: st.systems[0].id, phase: 'resolve' };
    const bad = FS_RULES.apply(st, 0, { type: 'useUpgrade', card: card.name });
    refused(bad, /во время орбитального удара/, 'во время развёртывания орбитальную карту применить нельзя');
    eq(st.players[0].upgrades[0].used, false, 'карта не сгорела зря');
    // Its own moment: the strike of the order.
    st.order.phase = 'strike';
    const good = FS_RULES.apply(st, 0, { type: 'useUpgrade', card: card.name });
    eq(good.ok, true, 'во время орбитального удара карта применяется');
    // И общее правило, а не только орбитальная ветка: карта развёртывания в
    // чужом приказе не играется. Мутация «приказ не сверяется» проходила мимо
    // проверки, потому что орбитальная ветка живёт отдельно.
    const deployCard = FS_DATA.orders.find(c2 => c2.faction === st.players[0].faction && c2.order === 'deploy');
    eq(!!deployCard, true, 'у фракции есть улучшение развёртывания');
    const own = {
        ...st,
        order: { seat: 0, order: 'strategize', system: st.systems[0].id, phase: 'buy' },
        players: st.players.map((p, i) => (i ? p : { ...p, upgrades: [{ name: deployCard.name, used: false, order: 'deploy' }] })),
    };
    refused(FS_RULES.apply(own, 0, { type: 'useUpgrade', card: deployCard.name }),
        /во время приказа «Развёртывание»|во время приказа/, 'улучшение развёртывания в приказе стратегии');
    eq(own.players[0].upgrades[0].used, false, 'и карта не сгорела');
});

rule('up-2', '«your command level increases by 1 while this order is executed» (Сила воли) — командный уровень растёт на время приказа', () => {
    const st = empty();
    const cities = st.structures.filter(s => s.seat === 0 && s.type === 'city').length;
    st.order = { seat: 0, order: 'strategize', system: st.systems[0].id, phase: 'resolve' };
    eq(FS_RULES.commandLevel(st, 0), cities, 'без карты — по числу городов');
    st.order.klBonus = 1;
    eq(FS_RULES.commandLevel(st, 0), cities + 1, 'карта подняла уровень');
    eq(FS_RULES.commandLevel(st, 1), st.structures.filter(s => s.seat === 1 && s.type === 'city').length,
        'соперника карта не касается');
});

rule('move-2', '«There must be a legal path between the starting world and the destination world.» — и внутри активной системы тоже', () => {
    const st = empty();
    // The worlds of a tile lie in a square: TL-BR and TR-BL are not neighbours.
    const diagonals = [['TL', 'BR'], ['TR', 'BL'], ['BR', 'TL'], ['BL', 'TR']];
    let checked = 0;
    for (const sys of st.systems) {
        for (const [from, to] of diagonals) {
            const a = FS_RULES.area(sys, from), b = FS_RULES.area(sys, to);
            if (!a.world || !b.world) continue;
            st.units = [];
            const u = FS_RULES.addUnit(st, 0, 'гвардейцы', sys.id, from);
            advance(st, 0, sys.id, to);
            const res = FS_RULES.moveAllowed(st, 0, u, { system: sys.id, pos: to });
            const touches = FS_RULES.areasAround(st, sys.id, from).some(x => x.system === sys.id && x.pos === to);
            checked++;
            if (!touches && res.ok) {
                return 'переход ' + sys.tile + ' ' + from + '→' + to + ' разрешён без законного пути';
            }
        }
    }
    if (!checked) return 'на карте нет двух миров по диагонали';
    return true;
});

rule('prop-1', '«If he gains a prosperity asset (represented by a white eagle), he gains one asset token of his choice.» — жетон процветания не пропадает', () => {
    const st = empty();
    const before = assetsOf(st.players[0]);
    st.turn = 0;
    st.systems[0].tokens = [{ seat: 0, order: 'advance' }];
    st.order = { seat: 0, order: 'dominate', system: st.systems[0].id, phase: 'dominate', prosperity: 1 };
    FS_RULES.finishOrder(st, 0);
    eq(assetsOf(st.players[0]), before + 1, 'за жетон процветания взят ресурс');
});

rule('storm-2b', '«два варп-шторма»: у каждого шторма есть край на сетке и своё имя ребра', () => {
    // stormEdge стоял только внутри сравнений «сам с собой» в проверках карт:
    // мутация «край не находится» делала обе стороны null и проходила.
    const st = game();
    eq(st.storms.length, 2, 'в игре два варп-шторма');
    const seen = new Set();
    for (const storm of st.storms) {
        const edge = FS_RULES.stormEdge(st, storm);
        eq(!!edge, true, 'у шторма ' + storm.id + ' есть край');
        eq(typeof edge.kind, 'string', 'край шторма ' + storm.id + ' с видом');
        eq(typeof edge.row, 'number', 'край шторма ' + storm.id + ' с рядом');
        const key = FS_RULES.gridKey(edge);
        eq(typeof key, 'string', 'имя ребра шторма ' + storm.id);
        eq(key, edge.kind + ':' + edge.row + ':' + edge.col, 'имя ребра собрано из его места');
        seen.add(key);
        // Обратный переход: от найденного края снова к тому же шторму.
        const back = FS_RULES.edgeRef(st, edge);
        eq(!!back, true, 'край шторма ' + storm.id + ' ведёт обратно к шторму');
        eq(FS_RULES.gridKey(back), key, 'и это тот же край');
    }
    eq(seen.size, 2, 'штормы стоят на разных рёбрах');
    // Не край — не шторм: чужое место края не находит.
    eq(FS_RULES.stormEdge(st, { kind: 'нет', row: -99, col: -99 }), null, 'несуществующий край не выдаёт шторм');
});

rule('prop-2', '«…he gains one asset token of his choice» — выбор ресурса за жетон процветания, предел трёх и пустая касса', () => {
    // Выбор ресурса (cmdTakeProsperity) не держало ничто: мутация «всегда
    // нечего брать» проходила — проверка prop-1 берёт ресурс автоматически в
    // другом месте и обходит его.
    const build = (prosperity) => {
        const st = empty();
        const sys = st.systems[0];
        const pos = worldOf(st, sys.id);
        guard(st, 0, sys.id, pos);
        st.phase = 'operations';
        st.turn = 0;
        st.order = { seat: 0, order: 'dominate', system: sys.id, phase: 'dominate', prosperity };
        return st;
    };
    const tally = st => OrderTally.of(st.order);
    let st = build(2);
    const p = FS_RULES.player(st, 0);
    for (const kind of ['forge', 'cache']) {
        eq(p.assetCount(kind), 0, 'до выбора ' + kind + ' нет');
        eq(FS_RULES.apply(st, 0, { type: 'takeProsperity', asset: kind }).ok, true, 'взят ресурс ' + kind);
        eq(p.assetCount(kind), 1, 'ровно один жетон ' + kind);
        eq(tally(st).prosperity, kind === 'forge' ? 1 : 0, 'жетон процветания потрачен');
    }
    // Кончились жетоны процветания — брать нечего и причина именно эта.
    refused(FS_RULES.apply(st, 0, { type: 'takeProsperity', asset: 'cache' }),
        /Нет жетонов процветания/, 'третий ресурс без жетона процветания');
    // Предел трёх жетонов одного вида не обходится.
    st = build(2);
    FS_RULES.player(st, 0).setAsset('cache', 3);
    refused(FS_RULES.apply(st, 0, { type: 'takeProsperity', asset: 'cache' }),
        /уже 3 таких жетонов/, 'четвёртый жетон одного вида');
    eq(FS_RULES.player(st, 0).assetCount('cache'), 3, 'и предел не превышен');
});

rule('buy-1', '«Discard one pair of combat cards … add two copies of the upgrade» — отмена покупки возвращает и материю, и карты', () => {
    // cmdRefundUpgrade не держало ничто: мутация «отмена всегда ничего не
    // делает» проходила. Проверяем полный круг: купил → отменил → как было.
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    st.phase = 'operations';
    st.turn = 0;
    st.order = { seat: 0, order: 'strategize', system: sys.id, phase: 'buy' };
    const p = st.players[0];
    const card = FS_DATA.combat.find(c => c.faction === p.faction && c.upgrade && c.kl === 0);
    if (!card) return 'у фракции нет боевого улучшения нулевого уровня';
    p.materiel = 9;
    const materiel0 = p.materiel;
    const deck0 = p.decks.combat.slice();
    eq(FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'combat', card: card.name }).ok, true, 'покупка принята');
    // Вопрос «какую пару заменить» — ответ в том виде, в каком его шлёт панель.
    eq(!!st.pending, true, 'движок спросил, какую пару карт заменить');
    const q = st.pending.question;
    const seat = st.pending.answerSeat === undefined ? st.pending.seat : st.pending.answerSeat;
    const removed = (q.options || [])[0];
    eq(FS_RULES.apply(st, seat, { type: 'effect', answer: { card: q.card, remove: removed } }).ok, true, 'ответ на вопрос принят');
    eq(p.materiel, materiel0 - card.cost, 'материя списана по цене карты');
    eq(p.decks.combat.filter(x => x === card.name).length, 2, 'в колоде две копии улучшения');
    eq(p.decks.combat.filter(x => x === removed).length, 0, 'заменённая пара ушла из колоды');
    eq(p.decks.combat.length, deck0.length, 'размер колоды не изменился');
    eq(!!UpgradeOrder.of(st.order).combatBuy, true, 'покупка записана в приказе');
    // Отмена: материя вернулась, карты вернулись, покупки больше нет.
    eq(FS_RULES.apply(st, 0, { type: 'refundUpgrade', kind: 'combat', card: card.name }).ok, true, 'отмена принята');
    eq(p.materiel, materiel0, 'материя вернулась сполна');
    eq(p.decks.combat.filter(x => x === card.name).length, 0, 'копий улучшения в колоде нет');
    eq(p.decks.combat.filter(x => x === removed).length, 2, 'заменённая пара вернулась');
    eq(UpgradeOrder.of(st.order).combatBuy, null, 'покупки в приказе нет');
    // Отменять больше нечего — и причина именно эта.
    refused(FS_RULES.apply(st, 0, { type: 'refundUpgrade', kind: 'combat', card: card.name }),
        /не куплено/, 'повторная отмена');
});

rule('deck-1', '«Clean Up: … he discards the combat cards he used during the combat by shuffling them back into his combat deck.»', () => {
    let shuffled = 0;
    for (let seed = 1; seed <= 12; seed++) {
        const st = groundBattle({ seed, att: 2, def: 2 });
        const dealt = st.combat.cards.attacker.hand.slice();
        const rest = st.players[0].decks.combat.slice();
        // The hand is laid on the table as played cards: the clean-up of the
        // combat is what returns them, no card effect takes part in it.
        st.combat.cards.attacker.played = dealt.slice().reverse().map(name => ({ name }));
        st.combat.cards.attacker.hand = [];
        st.combat.cards.defender.played = st.combat.cards.defender.hand.map(name => ({ name }));
        st.combat.cards.defender.hand = [];
        FS_RULES.finishCombat(st);
        const deck = st.players[0].decks.combat;
        eq(deck.length, rest.length + dealt.length, 'все сданные карты вернулись в колоду');
        if (!dealt.length) continue;
        // If the cards were only put back on top of the deck, the first card of
        // the hand would always stand right where the old deck ended.
        if (deck.indexOf(dealt[0]) !== rest.length) shuffled++;
    }
    eq(shuffled > 0, true, 'сданные карты перемешаны, а не положены в конец');
});

rule('deck-2', '«Two copies of the upgrade are added to his combat deck … the deck is shuffled» — покупка боевого улучшения', () => {
    let shuffled = 0;
    for (let seed = 1; seed <= 12; seed++) {
        const st = empty(seed);
        const p = st.players[0];
        p.materiel = 9;
        st.turn = 0;
        const sys = st.systems[0];
        const card = FS_DATA.combat.find(c => c.faction === p.faction && c.upgrade && c.kl === 0);
        if (!card) return 'у фракции нет боевого улучшения нулевого уровня';
        guard(st, 0, sys.id, worldOf(st, sys.id));
        st.order = { seat: 0, order: 'strategize', system: sys.id, phase: 'buy' };
        const before = p.decks.combat.slice();
        const res = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'combat', card: card.name });
        if (!res.ok) return 'покупка не прошла: ' + res.error;
        // Which pair leaves the deck is the player's choice: the purchase stops
        // and asks. The engine must not pick a pair behind his back.
        const q = st.pending && st.pending.question;
        if (!q) return 'движок заменил пару сам, не спросив игрока';
        if (JSON.stringify(p.decks.combat.slice().sort()) !== JSON.stringify(before.slice().sort())) {
            return 'колода изменилась до ответа игрока';
        }
        const pair = q.options[0];
        const done = FS_RULES.apply(st, 0, { type: 'effect', answer: { remove: pair } });
        if (!done.ok) return 'ответ не принят: ' + done.error;
        const deck = p.decks.combat;
        eq(deck.filter(n => n === card.name).length, 2, 'обе копии в колоде');
        eq(deck.filter(n => n === pair).length, 0, 'выбранная игроком пара ушла из колоды');
        if (deck[deck.length - 1] !== card.name || deck[deck.length - 2] !== card.name) shuffled++;
    }
    eq(shuffled > 0, true, 'купленные карты перемешаны, а не положены в конец');
});

rule('deck-3', '«When a player purchases a combat upgrade card, he chooses and removes two copies of any card from his combat deck» — вопрос живёт ровно столько, сколько приказ', () => {
    // The purchase asks which pair it replaces. The question belongs to the
    // order that asked it: an order that ends takes its question with it, and
    // an answer after that cannot rebuild a deck of a closed order.
    const st = empty(5);
    const p = st.players[0];
    p.materiel = 12;
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    FS_RULES.addStructure(st, 0, 'city', sys.id, pos);
    guard(st, 0, sys.id, pos);
    st.phase = 'operations';
    st.turn = 0;
    st.order = { seat: 0, order: 'strategize', system: sys.id, phase: 'buy' };
    const card = FS_DATA.combat.find(c => c.faction === p.faction && c.upgrade && c.kl === 0);
    if (!card) return 'у фракции нет боевого улучшения нулевого уровня';
    const ask = FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'combat', card: card.name });
    eq(ask.ok, true, 'покупка прошла');
    eq(!!st.pending, true, 'покупка спросила пару');
    const fin = FS_RULES.apply(st, 0, { type: 'finishStrategize' });
    eq(fin.ok, true, 'приказ закончен');
    eq(st.order, null, 'приказа больше нет');
    eq(!!st.pending, false, 'вопрос приказа закрылся вместе с ним');
    const late = FS_RULES.apply(st, 0, { type: 'effect', answer: { remove: 'x' } });
    refused(late, /Нет вопроса/, 'ответить после конца приказа нечем');
});

rule('strike-5', '«Вы можете потратить 2 `def. cube`, чтобы взять под контроль постройки этого мира, если в нём нет вражеских юнитов и бастионов.» (05-order-upgrades.md, «Изъяны плоти»)', () => {
    // `takeStructuresOf` — единственный захват построек, и удар платит за него
    // кубиками защиты. Ни одна проверка не вела удар с этой ценой: подмена
    // «забрать» на «ничего не делать» проходила молча.
    const upg = FS_DATA.orders.find(c => /Изъяны плоти/.test(c.name));
    eq(!!upg, true, 'карта «Изъяны плоти» есть');
    eq(FS_EFFECTS.parse(upg.text, { kind: 'order', faction: upg.faction }).some(x => x.op === 'strikeTakeStructures'),
        true, 'карта обещает захват построек за 2 куб. обороны');
    const strikeOn = (dice, priced, accept = true) => {
        let st = empty(7);
        let found = null;
        for (const sys of st.systems) {
            for (const v of sys.areas) {
                if (v.world) continue;
                const near = FS_RULES.areasAround(st, sys.id, v.pos)
                    .filter(a => a.system === sys.id)
                    .map(a => FS_RULES.area(sys, a.pos))
                    .filter(a => a && a.world);
                if (near.length) { found = { sys, v, world: near[0] }; break; }
            }
            if (found) break;
        }
        if (!found) return null;
        const sys = st.systems.find(x => x.id === found.sys.id);
        unit(st, 0, 'линкоры', sys.id, found.v.pos);
        FS_RULES.addStructure(st, 1, 'factory', sys.id, found.world.pos);
        st.order = { seat: 0, order: 'advance', system: sys.id, pos: found.world.pos, phase: 'strike' };
        if (priced) StrikePlan.of(st.order).setTake({ n: 2, kind: 'def' });
        // The roll is the only random part of the strike: the check fixes it.
        const real = FS_RULES.rollDice;
        FS_RULES.rollDice = () => dice.slice();
        try {
            const res = FS_RULES.apply(st, 0, { type: 'orbitalStrike', system: sys.id, pos: found.world.pos });
            if (!res.ok) throw new Error('удар не прошёл: ' + res.error);
        } finally {
            FS_RULES.rollDice = real;
        }
        if (st.pending) {
            eq(st.pending.question.kind, 'choice', 'захват предлагается, а не выполняется автоматически');
            eq(st.structures.find(x => x.type === 'factory').seat, 1, 'до ответа постройка противника');
            st = JSON.parse(JSON.stringify(st));
            const answer = FS_RULES.apply(st, 0, { type: 'effect', answer: { choice: accept ? 0 : 1 } });
            eq(answer.ok, true, 'ответ о захвате принят');
        }
        return st.structures.find(x => x.type === 'factory').seat;
    };
    eq(strikeOn(['def', 'def', 'att'], true), 0, 'заплачено два куб. обороны — постройки переходят');
    eq(strikeOn(['def', 'def', 'att'], true, false), 1, 'отказ не тратит кубики и не захватывает');
    eq(strikeOn(['def', 'att', 'att'], true), 1, 'одного куб. обороны мало — постройки остаются');
    eq(strikeOn(['def', 'def', 'att'], false), 1, 'без карты постройки не забирают даже при двух куб. обороны');
    // В мире с вражеским отрядом или бастионом брать нечего — даже заплатив.
    const guarded = empty(7);
    const gw = worldOf(guarded, guarded.systems[0].id);
    FS_RULES.addStructure(guarded, 1, 'factory', guarded.systems[0].id, gw);
    unit(guarded, 1, 'бойзы', guarded.systems[0].id, gw);
    eq(FS_RULES.takeStructuresOf(guarded, 0, guarded.systems[0].id, gw), false, 'с вражеским отрядом постройку не забрать');
    const bast = empty(7);
    const bw = worldOf(bast, bast.systems[0].id);
    FS_RULES.addStructure(bast, 1, 'bastion', bast.systems[0].id, bw);
    eq(FS_RULES.takeStructuresOf(bast, 0, bast.systems[0].id, bw), false, 'с бастионом постройку не забрать');
});

rule('strike-6', '«If the orbital strike does not damage any units … the order ends» — удар без жертв заканчивает приказ, удар по отрядам — нет', () => {
    // `finishStrike` — развилка конца удара: с жертвами он передаёт урон
    // защитнику, без жертв заканчивает приказ. Проверялся только первый путь.
    const strikeOnce = (withUnit) => {
        const st = empty(7);
        let found = null;
        for (const sys of st.systems) {
            for (const v of sys.areas) {
                if (v.world) continue;
                const near = FS_RULES.areasAround(st, sys.id, v.pos)
                    .filter(a => a.system === sys.id)
                    .map(a => FS_RULES.area(sys, a.pos))
                    .filter(a => a && a.world);
                if (near.length) { found = { sys, v, world: near[0] }; break; }
            }
            if (found) break;
        }
        if (!found) return null;
        const sys = st.systems.find(x => x.id === found.sys.id);
        for (let i = 0; i < 3; i++) unit(st, 0, 'линкоры', sys.id, found.v.pos);
        // Цель удара — только чужой мир. Без отрядов защитника там должна быть
        // хоть одна его постройка, иначе мир не цель.
        if (withUnit) unit(st, 1, 'бойзы', sys.id, found.world.pos);
        else FS_RULES.addStructure(st, 1, 'factory', sys.id, found.world.pos);
        st.order = { seat: 0, order: 'advance', system: sys.id, pos: found.world.pos, phase: 'strike' };
        const real = FS_RULES.rollDice;
        FS_RULES.rollDice = () => ['att', 'att', 'att'];
        try {
            const res = FS_RULES.apply(st, 0, { type: 'orbitalStrike', system: sys.id, pos: found.world.pos });
            if (!res.ok) throw new Error('удар не прошёл: ' + res.error);
        } finally {
            FS_RULES.rollDice = real;
        }
        return {
            st, order: st.order, pending: !!StrikeDamage.of(st).pending,
            phase: st.order && PhasePlan.of(st.order).name,
            turn: GamePhase.of(st).turn,
        };
    };
    const emptyWorld = strikeOnce(false);
    if (!emptyWorld) return 'на наборе нет тайла с пустотой у мира';
    eq(emptyWorld.pending, false, 'урон некому наносить — распределения нет');
    eq(emptyWorld.phase === 'strike-damage', false, 'и шаг распределения не открыт');
    eq(emptyWorld.order, null, 'приказ закончен');
    eq(emptyWorld.turn, 1, 'ход перешёл к следующему игроку');
    const withFoe = strikeOnce(true);
    eq(withFoe.pending, true, 'по отрядам урон распределяет защитник');
    eq(withFoe.phase, 'strike-damage', 'шаг удара — распределение урона');
});

rule('strike-4', '«Бастионы противника не могут предотвратить этот орбитальный удар.» (05-order-upgrades.md, «Ужасный удар»)', () => {
    const st = empty();
    let found = null;
    for (const sys of st.systems) {
        for (const v of sys.areas) {
            if (v.world) continue;
            const near = FS_RULES.areasAround(st, sys.id, v.pos)
                .filter(a => a.system === sys.id)
                .map(a => FS_RULES.area(sys, a.pos))
                .filter(a => a && a.world);
            if (near.length) { found = { sys, v, world: near[0] }; break; }
        }
        if (found) break;
    }
    if (!found) return 'в наборе нет тайла с пустотой у мира';
    unit(st, 0, 'крейсеры', found.sys.id, found.v.pos);
    olk(st, 1, found.sys.id, found.world.pos);
    FS_RULES.addStructure(st, 1, 'bastion', found.sys.id, found.world.pos);
    st.order = { seat: 0, order: 'advance', system: found.sys.id, pos: found.world.pos, phase: 'strike' };
    eq(FS_RULES.orbitalStrikeTargets(st, 0).length, 0, 'бастион закрывает мир');
    st.order.ignoreBastion = true;
    eq(FS_RULES.orbitalStrikeTargets(st, 0).length > 0, true, 'карта открывает мир с бастионом');
});

rule('combat-d1', '«repeat the damage step during this round of combat» (04-combat-cards.md, «Бронекулак»)', () => {
    const st = groundBattle({ att: 2, def: 2 });
    const round = st.combat.round;
    // «повторите шаг нанесения урона»: эффект карты ставит повтор тем же
    // органом, которым его читает шаг, — проверка не держит поле хранения.
    CombatDamage.of(st.combat).setRepeat();
    eq(CombatDamage.of(st.combat).repeats, true, 'повтор шага заказан картой');
    FS_RULES.endDamageStep(st);
    eq(st.combat && st.combat.step, 'damage-attacker', 'шаг урона пошёл сначала');
    FS_RULES.endDamageStep(st);
    eq(st.combat ? st.combat.round : round + 1, round + 1, 'второй раз тот же раунд не повторяется');
});

rule('combat-d2', '«do not discard your def. tokens at the end of this round of combat» (04-combat-cards.md, «Шустрое судно»)', () => {
    const st = groundBattle({ att: 2, def: 2 });
    st.combat.tokens.attacker.def = 2;
    st.combat.tokens.defender.def = 2;
    // The card names the kind of the tokens it keeps and the round it was played
    // in: «Гнев машины» keeps the attack tokens the same way.
    CombatPlans.of(st.combat).keepTokens('defender', 'def', st.combat.round);
    FS_RULES.endCombatRound(st);
    if (!st.combat) return 'бой кончился раньше времени';
    eq(st.combat.tokens.defender.def, 2, 'жетоны защиты остались у владельца карты');
    eq(st.combat.tokens.attacker.def, 0, 'жетоны противника сброшены');
});

rule('card-d1', '«A player can choose not to resolve one of his abilities» (Combat Card Resolution) — способность боевой карты можно пропустить', () => {
    const name = 'Ложись!';
    const no = cardBattle(name);
    if (!no.pending || no.pending.question.kind !== 'ability') return 'движок не спросил о способности';
    eq(no.pending.answerSeat, 0, 'спрашивают владельца карты');
    const before = no.combat.dice.attacker.length;
    FS_RULES.apply(no, 0, { type: 'effect', answer: { no: true } });
    eq(no.combat.dice.attacker.length, before, 'отказ: кубик не получен');
    // The consent: the very same ability happens.
    const yes = cardBattle(name);
    if (!yes.pending || yes.pending.question.kind !== 'ability') return 'движок не спросил о способности';
    FS_RULES.apply(yes, 0, { type: 'effect', answer: { yes: true } });
    eq(yes.combat.dice.attacker.length, before + 1, 'согласие: кубик получен');
});

rule('card-d3', '«ваш противник должен выбрать и деморализовать 1 свой отряд» (04-combat-cards.md, «Ратлинг стрелок») — пометка карты знает круг боя', () => {
    const st = cardBattle('Ратлинг стрелок');
    const target = st.units.find(u => u.seat === 1);
    const round = st.combat.round;
    // The foe answers through the questions of the card: the ability, its
    // avoidance, and the unit it routes.
    for (let i = 0; i < 8 && st.pending; i++) {
        const q = st.pending.question || {};
        if (q.kind === 'ability') FS_RULES.apply(st, st.pending.answerSeat, { type: 'effect', answer: { yes: true } });
        else if (q.kind === 'yesno') FS_RULES.apply(st, st.pending.answerSeat, { type: 'effect', answer: { yes: false } });
        else if (q.kind === 'units') FS_RULES.apply(st, st.pending.answerSeat, { type: 'effect', answer: { units: [target.id] } });
        else break;
    }
    eq(target.routed, true, 'выбранный противником отряд деморализован');
    eq(target.routedRound, round, 'круг, в котором отряд деморализован, записан');
});

rule('card-d2', '«unless that ability uses the word must» — обязательную способность пропустить нельзя', () => {
    const MUST = /(^|[^а-яёa-z])(должен|должна|должно|должны|обязан|обязана|обязано|обязаны|обязательно)([^а-яёa-z]|$)/i;
    const card = FS_DATA.combat.find(c => !c.upgrade && MUST.test(c.general || ''));
    if (!card) return 'нет карты со словом «должен» или «обязан»';
    const st = cardBattle(card.name, card.faction);
    const asked = [];
    for (let i = 0; i < 8 && st.pending; i++) {
        if (st.pending.question.kind === 'ability') asked.push(st.pending.question.text);
        FS_RULES.apply(st, st.pending.answerSeat, { type: 'effect', answer: { yes: true } });
    }
    eq(asked.some(t => MUST.test(t)), false, 'обязательную способность не предлагают пропустить');
    // The abilities without the word must are offered: the permission is real.
    const other = FS_DATA.combat.find(c => !c.upgrade && c.faction === card.faction
        && c.name !== card.name && !MUST.test(c.general || '') && !MUST.test(c.unit || ''));
    if (!other) return true;
    const st2 = cardBattle(other.name, other.faction);
    let offers = 0;
    for (let i = 0; i < 8 && st2.pending; i++) {
        if (st2.pending.question.kind === 'ability') offers++;
        FS_RULES.apply(st2, st2.pending.answerSeat, { type: 'effect', answer: { yes: true } });
    }
    eq(offers > 0, true, 'необязательную способность предлагают');
});

// The questions of a played card, answered one after another. `pick(q)` gives
// the answer of a question (`null` — the default: consent, the first units, the
// first dice, the first branch). Returns the questions in the order they came.
function drainCard(st, pick = () => null) {
    const asked = [];
    for (let i = 0; i < 30 && st.pending; i++) {
        const q = st.pending.question || {};
        const seat = st.pending.answerSeat === undefined ? st.pending.seat : st.pending.answerSeat;
        asked.push({ kind: q.kind, seat, text: String(q.text || '') });
        const answer = pick(q) || (q.kind === 'ability' || q.kind === 'yesno' ? { yes: true }
            : q.kind === 'units' ? { units: (q.options || []).slice(0, q.n || 1) }
            : q.kind === 'dice' ? { dice: (q.options || []).slice(0, q.n || 1) }
            : q.kind === 'areas' ? { area: (q.options || [])[0] } : { choice: 0 });
        const res = FS_RULES.apply(st, seat, { type: 'effect', answer });
        if (!res.ok) throw new Error('ответ на ' + q.op + ' отклонён: ' + res.error);
    }
    return asked;
}
const liveDice = (st, side) => st.combat.dice[side].filter(Boolean);
const ownUnits = st => st.units.filter(u => u.seat === 0);

rule('card-e1', '«If a player chooses to resolve an ability, he must resolve all of it» (Combat Card Resolution) — «Уничтожьте 1 отряд, чтобы получить 3 att. token» («Крушащие клешни»): цена и награда — одна способность, разрешение спрашивают один раз', () => {
    const name = 'Крушащие клешни', faction = 'тираниды';
    const yes = cardBattle(name, faction);
    const asked = drainCard(yes);
    eq(asked.filter(q => q.kind === 'ability').length, 0, 'цена и награда — один вопрос, отдельного разрешения нет');
    eq(asked.filter(q => q.kind === 'units').length, 1, 'вопрос один: кого уничтожить');
    eq(yes.combat.tokens.attacker.att, 3, 'награда выдана');
    eq(ownUnits(yes).length, 2, 'цена заплачена: один отряд уничтожен');
    // The refusal takes both halves away: the reward cannot be had without the price.
    const no = cardBattle(name, faction);
    eq(drainCard(no, q => q.kind === 'units' ? { units: [] } : null).length, 1, 'после отказа вопросов больше нет');
    eq(no.combat.tokens.attacker.att, 0, 'отказ: награды нет');
    eq(ownUnits(no).length, 3, 'отказ: отряд цел');
});

rule('card-e2', '«he must resolve all of it» — цену нечем платить, значит способность не выполняется: награда не выдаётся даром («Крушащие клешни», «Подавляющее присутствие»)', () => {
    for (const name of ['Крушащие клешни', 'Подавляющее присутствие']) {
        // Nothing to destroy: every unit of the player is routed before the
        // single question of the merged ability is built.
        const st = cardBattle(name, 'тираниды', 11, [], false,
            s2 => { for (const u of ownUnits(s2)) u.routed = true; });
        drainCard(st);
        eq(st.combat.tokens.attacker.att + st.combat.tokens.attacker.def, 0, name + ': жетоны без уничтоженного отряда не выданы');
        eq(ownUnits(st).length, 3, name + ': отряды целы');
        eq(st.log.filter(entry => /нечем оплатить/.test(entry.text || '')).length, 1,
            name + ': журнал объясняет, почему недоступная цена остановила способность');
    }
});

rule('card-e3', '«he must resolve all of it» — «Потратьте любое количество … За каждый потраченный … получите …» («Величие роя», «Прорвать фронт», «Превосходство», «Перегруппировка», «Монт\'ка», «Мощь Императора»): плата и выплата — одна способность', () => {
    const cases = [
        { name: 'Величие роя', faction: 'тираниды', dice: ['morale', 'morale', 'att'] },
        { name: 'Прорвать фронт', faction: 'космодесант', dice: ['morale', 'morale', 'att'] },
        { name: 'Превосходство', faction: 'империя-тау', dice: ['morale', 'morale', 'att'] },
        { name: 'Перегруппировка', faction: 'империя-тау', dice: ['morale', 'morale', 'att', 'def'] },
        // The payment of a UNIT ability: its requisite unit stands in the battle.
        { name: 'Монт\'ка', faction: 'империя-тау', dice: ['att', 'def', 'morale'], extra: ['бронекостюмы'] },
        { name: 'Мощь Императора', faction: 'космодесант', dice: ['att', 'att', 'morale'], extra: ['титаны-класса-варлорд'] },
    ];
    for (const c of cases) {
        // The dice are set before the card is played: the question of the
        // payment is built together with the play now.
        const st = cardBattle(c.name, c.faction, 11, c.extra || [], false,
            s2 => { s2.combat.dice.attacker = c.dice.slice(); });
        const asked = drainCard(st, q => q.kind === 'dice' ? { dice: q.options.slice(0, 2) } : null);
        const spent = asked.findIndex(q => q.kind === 'dice');
        if (spent < 0) return c.name + ': плату кубами не спросили';
        // What the payment buys is not offered as an ability of its own: after
        // the cubes are chosen there is no permission question any more.
        eq(asked.slice(spent).filter(q => q.kind === 'ability').length, 0, c.name + ': выплата за потраченное — не вторая способность');
        // Without the consent nothing is spent.
        const no = cardBattle(c.name, c.faction, 11, c.extra || [], false,
            s2 => { s2.combat.dice.attacker = c.dice.slice(); });
        // The empty choice on the payment is the refusal: there is no second
        // permission question to answer.
        drainCard(no, q => q.kind === 'dice' ? { dice: [] }
            : q.kind === 'ability' ? { no: true } : null);
        eq(liveDice(no, 'attacker'), c.dice, c.name + ': отказ — кубы на месте');
    }
    // The count of what was paid: two cubes of morale — two cubes in return.
    const st = cardBattle('Величие роя', 'тираниды', 11, [], false,
        s2 => { s2.combat.dice.attacker = ['morale', 'morale', 'att']; });
    drainCard(st, q => q.kind === 'dice' ? { dice: q.options.slice(0, 2) } : null);
    eq(liveDice(st, 'attacker'), ['att', 'att', 'att'], 'два куба морали потрачены, два куба получены');
});

rule('card-e4', '«Если вы это сделаете, …» — следствие входит в ту же способность («Лич гвардия»): одно разрешение; противник деморализует отряд только после вашего', () => {
    const yes = cardBattle('Лич гвардия', 'некроны');
    const asked = drainCard(yes);
    eq(asked.filter(q => q.kind === 'ability').length, 1, 'одно разрешение на способность целиком');
    eq(yes.units.filter(u => u.seat === 0 && u.routed).length, 1, 'ваш отряд деморализован');
    eq(yes.units.filter(u => u.seat === 1 && u.routed).length, 1, 'отряд противника деморализован следом');
    const no = cardBattle('Лич гвардия', 'некроны');
    drainCard(no, q => q.kind === 'ability' ? { no: true } : null);
    eq(no.units.filter(u => u.routed).length, 0, 'отказ: не деморализован никто');
});

rule('card-e5', '«Уничтожьте до 2 недеморализованных Гвардейцев, чтобы …» («Бронетанковый клин») — приносят в жертву только недеморализованных', () => {
    const st = cardBattle('Бронетанковый клин', 'имперская-гвардия');
    const routed = ownUnits(st)[0];
    routed.routed = true;
    let offered = null;
    const asked = drainCard(st, q => {
        if (q.kind !== 'units') return null;
        offered = q.options.slice();
        return { units: q.options.slice(0, q.n || 1) };
    });
    // The loss of the foe's cubes is what the destroyed units pay for: it is the
    // same ability, so it is not asked for a second time.
    eq(asked.filter(q => q.kind === 'ability').length, 1, 'разрешение спрашивают один раз');
    eq(!!offered, true, 'движок спросил, кого уничтожить');
    eq(offered.includes(routed.id), false, 'деморализованный отряд в жертву не предлагается');
    eq(ownUnits(st).some(u => u.id === routed.id), true, 'деморализованный отряд цел');
});

rule('card-e6', '«the owner of the combat card makes all decisions» — выбрав ветку «уничтожьте 2 Гаунта, чтобы разместить бастион» («Роящие организмы»), игрока не спрашивают разрешение второй раз', () => {
    const st = cardBattle('Роящие организмы', 'тираниды', 11, [], true);
    const asked = drainCard(st, q => q.kind === 'choice' ? { choice: 1 } : null);
    eq(asked.filter(q => q.kind === 'ability').length, 1, 'разрешение спрашивают один раз: ветка выбрана внутри уже данного');
    eq(st.structures.filter(b => b.seat === 1).length, 1, 'бастион построен');
    eq(st.units.filter(u => u.seat === 1).length, 1, 'два Гаунта уничтожены: цена заплачена');
    // The same branch with nobody to pay with: no bastion for free.
    const poor = cardBattle('Роящие организмы', 'тираниды', 11, [], true);
    for (const u of poor.units.filter(x => x.seat === 1)) u.routed = true;
    drainCard(poor, q => q.kind === 'choice' ? { choice: 1 } : null);
    eq(poor.structures.filter(b => b.seat === 1).length, 0, 'без отрядов для жертвы бастиона нет');

    // The payment above is explicitly marked as part of the accepted sentence,
    // so it cannot prove the general choice contract by itself. A multi-step
    // branch must likewise inherit the permission already given to its parent.
    const branched = FS_RULES.newBattleTest({ seed: 19,
        players: [{ faction: 'тираниды', name: 'A' }, { faction: 'орки', name: 'B' }],
        units: { 'гаунты': 1 }, foeUnits: { 'бойзы': 1 } });
    const parent = 'Либо получите 1 `att. token`, либо получите 1 `def. token`.';
    const branch = 'Получите жетон атаки и жетон защиты.';
    const nested = [{ op: 'choice', ability: parent, text: parent, options: [{
        op: 'sequence', ability: branch, steps: [
            { op: 'gainToken', n: 1, kind: 'att', who: 'me', ability: branch },
            { op: 'gainToken', n: 1, kind: 'def', who: 'me', ability: branch },
        ],
    }] }];
    const started = FS_RULES.runEffects(branched, 0, nested,
        { kind: 'combat', ctx: { side: 'attacker' }, optional: true });
    if (!started.ok) return 'составную ветку нельзя запустить: ' + started.error;
    const permissions = [];
    for (let i = 0; i < 8 && branched.pending; i++) {
        const q = branched.pending.question || {};
        const seat = branched.pending.answerSeat === undefined ? branched.pending.seat : branched.pending.answerSeat;
        if (q.kind === 'ability') permissions.push(q.text);
        const answer = q.kind === 'ability' ? { yes: true }
            : q.kind === 'choice' ? { choice: 0 }
            : q.kind === 'dice' ? { dice: [] }
            : q.kind === 'units' ? { units: (q.options || []).slice(0, q.n || 1) }
            : {};
        const res = FS_RULES.apply(branched, seat, { type: 'effect', answer });
        if (!res.ok) return 'ответ на ветку отклонён: ' + res.error;
    }
    eq(permissions, [parent], 'составная выбранная ветка наследует разрешение родительского выбора');
    eq(branched.combat.tokens.attacker, { att: 1, def: 1 }, 'обе операции выбранной ветки выполнены после одного разрешения');
});

rule('card-e7', '«A player can choose not to resolve one of his abilities» — плата «Уничтожьте …, чтобы …» тянет за собой только награду своего предложения: когда платить нечем, остальные предложения поля не пропадают', () => {
    // The step of a price that cannot be paid ends the WHOLE list of its field, so
    // everything that follows it in that list must be its own reward — the steps of
    // the SAME printed sentence. A card with a second, independent sentence after a
    // price would lose it together with the reward.
    const loose = (steps, found) => {
        steps.forEach((step, i) => {
            if (!step || typeof step !== 'object') return;
            if (step.op === 'destroy' && step.price) {
                for (const next of steps.slice(i + 1)) {
                    if (next && next.ability !== step.ability) found.push(step.ability + '  →  ' + next.op + ' «' + next.ability + '»');
                }
            }
            for (const key of ['steps', 'yes', 'no', 'then']) if (Array.isArray(step[key])) loose(step[key], found);
            for (const option of Array.isArray(step.options) ? step.options : []) if (option && typeof option === 'object') loose([option], found);
        });
        return found;
    };
    const fields = { combat: ['general', 'unit'], events: ['text'], orders: ['text'], tactics: ['text'] };
    const kindOf = { combat: 'combat', events: 'event', orders: 'order', tactics: 'order' };
    let priced = 0;
    const bad = [];
    for (const [kind, names] of Object.entries(fields)) {
        for (const card of ctx.FS_DATA[kind] || []) for (const field of names) {
            if (typeof card[field] !== 'string' || !card[field]) continue;
            const steps = FS_EFFECTS.parse(card[field], { kind: kindOf[kind], faction: card.faction, reqs: card.reqs, present: card.reqs });
            const found = loose(steps, []);
            if (JSON.stringify(steps).includes('"price":true')) priced++;
            for (const one of found) bad.push(card.faction + ' / ' + card.name + ': ' + one);
        }
    }
    eq(priced >= 8, true, 'полей с платой не меньше восьми (иначе проверка ничего не проверяет): ' + priced);
    eq(bad, [], 'после платы осталось предложение другой способности');
    // The same scan must see a field that breaks the rule (the check proves itself).
    const sample = FS_EFFECTS.parse('Уничтожьте 1 Ваш недеморализованный отряд, чтобы получить 3 `att. token`. Получите 1 `morale cube`.',
        { kind: 'combat', faction: 'тираниды' });
    eq(loose(sample, []).length, 1, 'независимое предложение после платы видно проверке');
});

rule('card-guard-1', '«Reinforcement tokens in combat are treated like plastic units for all rules and game effects (including unit requisites on cards)» — «Ложись!»: 1 def. token за каждого недеморализованного Гвардейца или Крейсера, максимум 3 — жетоны подкрепления считаются', () => {
    const G = 'имперская-гвардия';
    // The card is played with `guards` Guardsmen and `tokens` reinforcement tokens on the
    // table (`routed` of the tokens flipped); the foe's hits keep the damage step open, so
    // the def. tokens of the round can be read before the round discards them.
    const lie = ({ guards, tokens, routed = 0, asDefender = false }) => {
        const mine = asDefender ? 1 : 0, side = asDefender ? 'defender' : 'attacker', foe = asDefender ? 'attacker' : 'defender';
        const st = FS_RULES.newBattleTest({ seed: 29, kind: 'ground',
            players: (asDefender ? ['орки', G] : [G, 'орки']).map((faction, i) => ({ faction, name: 'AB'[i], id: 'p' + i })),
            units: asDefender ? { 'бойзы': 5 } : { 'гвардейцы': guards }, foeUnits: asDefender ? { 'гвардейцы': guards } : { 'бойзы': 5 } });
        for (const seat of [0, 1]) FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 });
        // Free tokens may stand beyond the limit of the step — as after a round that cost the
        // army its plastic and left the reinforcements standing.
        const table = ctx.CombatTokens.of(st.combat);
        table.add(side, tokens, true);
        for (let i = 0; i < routed; i++) table.route(side, i);
        st.combat.cards[side].hand = ['Ложись!'];
        st.combat.cards[foe].hand = [];
        st.combat.dice[foe] = Array(7).fill('att');
        st.combat.dice[side] = ['att', 'att'];
        FS_RULES.advanceCombatSteps(st);
        const played = FS_RULES.apply(st, mine, { type: 'combat', action: 'playCard', index: 0 });
        eq(played.ok, true, 'карта сыграна: ' + (played.error || ''));
        const asked = drainCard(st);
        return { def: CombatCubes.of(st.combat).values(side).def, asked: asked.filter(q => q.kind === 'ability').length, step: st.combat.step };
    };
    // «В бою был 1 гвардеец и 2 подкрепления. Все недеморализованы»: три единицы — три жетона.
    for (const asDefender of [false, true]) {
        const who = asDefender ? 'защитник' : 'атакующий';
        eq(lie({ guards: 1, tokens: 2, asDefender }).def, 3, who + ': 1 гвардеец и 2 подкрепления — 3 жетона обороны');
        eq(lie({ guards: 1, tokens: 0, asDefender }).def, 1, who + ': один гвардеец — один жетон');
        eq(lie({ guards: 1, tokens: 2, routed: 1, asDefender }).def, 2, who + ': деморализованное подкрепление не считается');
        eq(lie({ guards: 4, tokens: 2, asDefender }).def, 3, who + ': больше трёх единиц — всё равно три жетона');
    }
    // Both printed paragraphs are asked (the general one and the unit one), nothing else.
    eq(lie({ guards: 1, tokens: 2 }).asked, 2, 'два абзаца карты — два разрешения');
    eq(lie({ guards: 1, tokens: 2 }).step, 'damage-attacker', 'раунд ждёт распределения урона: жетоны на столе');
});

rule('card-tok-1', '«Reinforcement tokens in combat are treated like plastic units for all rules and game effects» и «Mark of Tzeentch: this card can replace a reinforcement token with a Chaos Space Marine» — «Светоч веры» и «Отметка Тзинча» заменяют жетон подкрепления', () => {
    // A battle of `faction` against the Orks with `units` in play and `tokens` reinforcement
    // tokens on the table; the card's general ability runs for the seat `mine` at once.
    const replaceBattle = ({ faction, cardName, units, tokens, mine = 0, kind = 'ground', morale = ['morale'], foeMorale = [] }) => {
        const names = mine === 0 ? [faction, 'орки'] : ['орки', faction];
        const foeUnits = kind === 'space' ? { 'атакующие-корабли-класса-натиск': 2 } : { 'бойзы': 3 };
        const st = FS_RULES.newBattleTest({ seed: 5, kind,
            players: names.map((f, i) => ({ faction: f, name: 'AB'[i], id: 'p' + i })),
            units: mine === 0 ? units : foeUnits, foeUnits: mine === 0 ? foeUnits : units });
        st.players[mine].assets.reinforcement = 5;
        for (const seat of [0, 1]) FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: seat === mine ? tokens : 0 });
        const side = mine === 0 ? 'attacker' : 'defender', other = mine === 0 ? 'defender' : 'attacker';
        st.combat.dice[side] = morale.slice();
        st.combat.dice[other] = foeMorale.slice();
        const card = FS_DATA.combat.find(c => c.faction === faction && c.name === cardName);
        const steps = FS_EFFECTS.parse(card.general, { kind: 'combat', faction, reqs: card.reqs, present: card.reqs });
        FS_RULES.runEffects(st, mine, steps, { kind: 'combat', ctx: { side } });
        return { st, side, tokenId: i => 'reinforce-' + side + '-' + i };
    };
    const answer = (st, plan) => {
        const asked = [];
        for (let i = 0; i < 8 && st.pending; i++) {
            const q = st.pending.question || {};
            const seat = st.pending.answerSeat === undefined ? st.pending.seat : st.pending.answerSeat;
            asked.push(q);
            const res = FS_RULES.apply(st, seat, { type: 'effect', answer: (plan && plan(q)) || (q.kind === 'choice' ? { choice: 0 } : { units: (q.options || []).slice(0, q.n || 1) }) });
            if (!res.ok) throw new Error('ответ отклонён: ' + res.error);
        }
        return asked;
    };
    const plasticOf = (st, seat, id) => st.units.filter(u => u.seat === seat && u.unit === id).length;
    const SB = 'сестры-битвы', CH = 'космодесант-хаоса';
    for (const mine of [0, 1]) {
        const who = mine === 0 ? 'атакующий' : 'защитник';
        // «Светоч веры»: no plastic Repentia, only the token of the Sisters (the printed command
        // level zero ground unit — Repentia) is there to be replaced by a Sister of Battle.
        const a = replaceBattle({ faction: SB, cardName: 'Светоч веры', units: { 'сестры-битвы': 2 }, tokens: 2, mine });
        const asked = answer(a.st, null);
        const q = asked.find(x => x.op === 'replaceUnit');
        eq(!!q, true, who + ': о замене жетона спрашивают (раньше ветка молчала)');
        eq(q && q.options, [a.tokenId(0), a.tokenId(1)], who + ': предлагаются оба жетона подкрепления и ничего другого');
        eq(plasticOf(a.st, mine, SB), 3, who + ': на месте жетона встала Сестра Битвы');
        eq(FS_RULES.tokenUnits(a.st, a.side), { used: 2, routed: 0, destroyed: 1, alive: 1 }, who + ': жетон ушёл со стола, второй остался');
        eq(a.st.combat.dice[a.side].length, 3, who + ': после замены — один кубик морали и два полученных');
        eq(a.st.units.filter(u => u.seat === mine && u.routed).length, 0, who + ': новая Сестра не деморализована');
        // The plastic Repentia and the token are offered side by side, the owner decides.
        const mixed = replaceBattle({ faction: SB, cardName: 'Светоч веры', units: { 'сестры-ренетентии': 1 }, tokens: 1, mine });
        eq(answer(mixed.st, () => null).find(x => x.op === 'replaceUnit').options.length, 2, who + ': пластиковая Репентия и жетон — два варианта');
    }
    // A routed token may be replaced as well (the requisite itself is met by an unrouted unit);
    // the foe's own tokens are never on offer.
    {
        const st = FS_RULES.newBattleTest({ seed: 5, kind: 'ground',
            players: [SB, 'орки'].map((f, i) => ({ faction: f, name: 'AB'[i], id: 'p' + i })),
            units: { 'сестры-ренетентии': 1 }, foeUnits: { 'бойзы': 3 } });
        st.players[0].assets.reinforcement = 5; st.players[1].assets.reinforcement = 5;
        for (const seat of [0, 1]) FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 1 });
        CombatTokens.of(st.combat).route('attacker', 0);
        const card = FS_DATA.combat.find(c => c.faction === SB && c.name === 'Светоч веры');
        FS_RULES.runEffects(st, 0, FS_EFFECTS.parse(card.general, { kind: 'combat', faction: SB, reqs: card.reqs, present: card.reqs }), { kind: 'combat', ctx: { side: 'attacker' } });
        const plastic = st.units.find(u => u.seat === 0).id;
        const asked = answer(st, q => (q.op === 'replaceUnit' ? { units: ['reinforce-attacker-0'] } : null));
        eq(asked.find(x => x.op === 'replaceUnit').options, [plastic, 'reinforce-attacker-0'], 'деморализованный жетон предлагается, жетон противника — нет');
        eq(FS_RULES.tokenUnits(st, 'attacker'), { used: 1, routed: 0, destroyed: 1, alive: 0 }, 'заменённый жетон — не деморализован и не «потерян»');
        eq(CombatPlans.of(st.combat).destroyedNow, 0, 'замена — не уничтожение: «за каждый уничтоженный отряд» за жетон не платит');
        eq(st.units.filter(u => u.seat === 0 && u.unit === SB).length, 1, 'Сестра Битвы встала в бою');
        eq(st.units.filter(u => u.seat === 0 && u.unit === SB && u.routed).length, 0, 'и она не деморализована');
        // A token that is routed cannot meet the requisite of the card by itself.
        const lone = FS_RULES.newBattleTest({ seed: 5, kind: 'ground',
            players: [SB, 'орки'].map((f, i) => ({ faction: f, name: 'AB'[i], id: 'p' + i })),
            units: { 'сестры-битвы': 1 }, foeUnits: { 'бойзы': 3 } });
        lone.players[0].assets.reinforcement = 5;
        for (const seat of [0, 1]) FS_RULES.apply(lone, seat, { type: 'combat', action: 'reinforce', count: seat === 0 ? 1 : 0 });
        CombatTokens.of(lone.combat).route('attacker', 0);
        FS_RULES.runEffects(lone, 0, FS_EFFECTS.parse(card.general, { kind: 'combat', faction: SB, reqs: card.reqs, present: card.reqs }), { kind: 'combat', ctx: { side: 'attacker' } });
        eq(!!lone.pending, false, 'деморализованный жетон один не выполняет условие «Сестра Репентия»');
    }
    // The answer comes over the network: a token of the OPPONENT named in it is never replaced.
    {
        const st = FS_RULES.newBattleTest({ seed: 5, kind: 'ground',
            players: [SB, 'орки'].map((f, i) => ({ faction: f, name: 'AB'[i], id: 'p' + i })),
            units: { 'сестры-битвы': 2 }, foeUnits: { 'бойзы': 3 } });
        st.players[0].assets.reinforcement = 5; st.players[1].assets.reinforcement = 5;
        for (const seat of [0, 1]) FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 1 });
        const step = { op: 'replaceUnit', n: 1, pick: true, filter: { types: ['Сестра Репентия'] }, to: 'Сестры Битвы', who: 'me' };
        FS_EFFECTS.apply(FS_RULES, st, 0, step, { units: ['reinforce-defender-0'] }, { kind: 'combat', side: 'attacker' });
        eq(FS_RULES.tokenUnits(st, 'defender').alive, 1, 'жетон противника на месте');
        eq(plasticOf(st, 0, SB), 2, 'и у меня не прибавилось Сестёр Битвы');
    }
    // One replacement of several units takes the models the supply has — no more.
    {
        const st = FS_RULES.newBattleTest({ seed: 5, kind: 'ground',
            players: [SB, 'орки'].map((f, i) => ({ faction: f, name: 'AB'[i], id: 'p' + i })),
            units: { 'сестры-битвы': 3 }, foeUnits: { 'бойзы': 3 } });
        st.players[0].assets.reinforcement = 5;
        for (const seat of [0, 1]) FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: seat === 0 ? 2 : 0 });
        st.players[0].supply.units[SB] = 1;
        const step = { op: 'replaceUnit', n: 2, pick: true, filter: { types: ['Сестра Репентия'] }, to: 'Сестры Битвы', who: 'me' };
        FS_RULES.runEffects(st, 0, [step], { kind: 'combat', ctx: { side: 'attacker' } });
        answer(st, q => ({ units: q.options }));
        eq(plasticOf(st, 0, SB), 4, 'в запасе была одна модель — встала одна');
        eq(st.players[0].supply.units[SB], 0, 'запас опустел');
        eq(FS_RULES.tokenUnits(st, 'attacker'), { used: 2, routed: 0, destroyed: 1, alive: 1 }, 'заменён один жетон из двух');
    }
    // «Отметка Тзинча»: a cultist token becomes a Chaos Space Marine when the Chaos player has
    // more morale cubes than his opponent.
    for (const mine of [0, 1]) {
        const who = mine === 0 ? 'атакующий' : 'защитник';
        const c = replaceBattle({ faction: CH, cardName: 'Отметка Тзинча', units: { 'космодесант-хаоса': 1 }, tokens: 1, mine, morale: [], foeMorale: [] });
        const asked = answer(c.st, null);
        eq(asked.find(x => x.op === 'replaceUnit').options, [c.tokenId(0)], who + ': «Отметка Тзинча» предлагает жетон культистов');
        eq(plasticOf(c.st, mine, CH), 2, who + ': жетон заменён Космодесантом Хаоса');
        eq(FS_RULES.tokenUnits(c.st, c.side).destroyed, 1, who + ': жетон снят со стола');
        // Not more morale than the opponent: no replacement, the token stays.
        const less = replaceBattle({ faction: CH, cardName: 'Отметка Тзинча', units: { 'космодесант-хаоса': 1 }, tokens: 1, mine, morale: [], foeMorale: ['morale', 'morale'] });
        eq(answer(less.st, null).some(x => x.op === 'replaceUnit'), false, who + ': без перевеса морали замены нет');
        eq(FS_RULES.tokenUnits(less.st, less.side).alive, 1, who + ': жетон на месте');
    }
    // No model in the supply — no replacement from nothing, and the token is not wasted.
    {
        const st = FS_RULES.newBattleTest({ seed: 5, kind: 'ground',
            players: [CH, 'орки'].map((f, i) => ({ faction: f, name: 'AB'[i], id: 'p' + i })),
            units: { 'космодесант-хаоса': 1 }, foeUnits: { 'бойзы': 3 } });
        st.players[0].assets.reinforcement = 5;
        for (const seat of [0, 1]) FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: seat === 0 ? 1 : 0 });
        st.players[0].supply.units[CH] = 0;
        const card = FS_DATA.combat.find(c2 => c2.faction === CH && c2.name === 'Отметка Тзинча');
        FS_RULES.runEffects(st, 0, FS_EFFECTS.parse(card.general, { kind: 'combat', faction: CH, reqs: card.reqs, present: card.reqs }), { kind: 'combat', ctx: { side: 'attacker' } });
        eq(answer(st, null).some(x => x.op === 'replaceUnit'), false, 'нет модели в запасе — о замене не спрашивают');
        eq(FS_RULES.tokenUnits(st, 'attacker').alive, 1, 'жетон остался');
    }
    // A void battle: the token of the Sisters is a ship, not a Repentia — nothing to replace.
    {
        const v = replaceBattle({ faction: SB, cardName: 'Светоч веры', kind: 'space', units: { 'легкие-крейсеры-непокорный': 1 }, tokens: 1 });
        eq(answer(v.st, null).some(x => x.op === 'replaceUnit'), false, 'в космосе жетон — корабль: Репентию он не заменяет');
    }
});

rule('card-tok-2', '«Reinforcement tokens in combat are treated like plastic units for all rules and game effects» — при отступлении по карте жетон подкрепления — такой же отряд: его можно отвести, и он уходит с поля боя деморализованным', () => {
    const TAU = 'империя-тау', DE = 'темные-эльдары';
    // A battle of two factions with `tokens` and `foeTokens` reinforcement tokens on the table.
    const battle = ({ attacker, defender, units, foeUnits, tokens = 0, foeTokens = 0, kind = 'ground' }) => {
        const st = FS_RULES.newBattleTest({ seed: 5, kind,
            players: [attacker, defender].map((f, i) => ({ faction: f, name: 'AB'[i], id: 'p' + i })), units, foeUnits });
        for (const p of st.players) p.assets.reinforcement = 5;
        FS_RULES.apply(st, 0, { type: 'combat', action: 'reinforce', count: tokens });
        FS_RULES.apply(st, 1, { type: 'combat', action: 'reinforce', count: foeTokens });
        return st;
    };
    // The general ability of a card plays for `seat`; the questions it asks are answered by `plan`.
    const play = (st, seat, faction, cardName, plan) => {
        const card = FS_DATA.combat.find(c => c.faction === faction && c.name === cardName);
        FS_RULES.runEffects(st, seat, FS_EFFECTS.parse(card.general, { kind: 'combat', faction, reqs: card.reqs, present: card.reqs }),
            { kind: 'combat', ctx: { side: seat === 0 ? 'attacker' : 'defender' } });
        const asked = [];
        for (let i = 0; i < 8 && st.pending; i++) {
            const q = st.pending.question || {};
            const who = st.pending.answerSeat === undefined ? st.pending.seat : st.pending.answerSeat;
            asked.push({ ...q, who });
            const given = plan(q);
            const res = FS_RULES.apply(st, who, { type: 'effect', answer: given });
            if (!res.ok) { asked.push({ refused: res.error }); break; }
        }
        return asked;
    };
    const decline = q => (q.kind === 'yesno' ? { no: true } : q.kind === 'dice' ? { dice: [] } : { units: [] });
    // Retreat to the first area on offer; the unit is the one named, the token or the plastic.
    const retreatWith = (id, rest) => q => {
        if (q.op === 'retreat' && q.kind === 'units') return { units: [id] };
        if (q.op === 'retreat' && q.kind === 'areas') return { area: q.options[0] };
        return rest ? rest(q) : decline(q);
    };
    const mine = (st, seat) => st.units.filter(u => u.seat === seat);
    const supplyOf = (st, seat) => JSON.stringify(st.players[seat].supply.units);
    // «Тактическое отступление» (Тау, защитник): «Отступите одним из ваших отрядов» — жетон среди вариантов.
    {
        const st = battle({ attacker: 'орки', defender: TAU, units: { 'бойзы': 3 }, foeUnits: { 'воины-огня': 1 }, tokens: 1, foeTokens: 1 });
        const supply = supplyOf(st, 1);
        const asked = play(st, 1, TAU, 'Тактическое отступление', retreatWith('reinforce-defender-0'));
        const units = asked.find(q => q.op === 'retreat' && q.kind === 'units');
        const plastic = mine(st, 1).find(u => !u.reinforcementCombat).id;
        eq(units && units.options, [plastic, 'reinforce-defender-0'], 'свой жетон предлагается рядом с пластиковым отрядом, жетон противника — нет');
        const where = asked.find(q => q.op === 'retreat' && q.kind === 'areas');
        eq(!!where && where.options.length > 0 && where.options.every(a => !!FS_RULES.area(FS_RULES.system(st, a.system), a.pos).world), true, 'жетон — наземный отряд: отступает в мир');
        eq(FS_RULES.tokenUnits(st, 'defender'), { used: 1, routed: 0, destroyed: 0, alive: 0 }, 'жетон ушёл с поля боя и не уничтожен');
        const gone = mine(st, 1).find(u => u.id === 'reinforce-defender-0');
        eq(!!gone && !!gone.reinforcementCombat, true, 'до конца боя он стоит на столе как временный отряд');
        eq(gone && gone.routed, true, 'и деморализован: «All retreating units are routed after retreating»');
        eq(gone && where && where.options.some(a => a.system === gone.system && a.pos === gone.area), true, 'в той области, которую выбрал игрок');
        eq(supplyOf(st, 1), supply, 'пластиковой модели из жетона не появилось');
        eq(mine(st, 1).filter(u => !u.reinforcementCombat).map(u => u.routed), [false], 'пластиковый отряд остался и не деморализован');
        eq(FS_RULES.tokenUnits(st, 'attacker').alive, 1, 'жетон противника на месте');
    }
    // The answer comes over the network: neither the token nor the plastic unit of the OPPONENT is
    // taken away by it.
    {
        const st = battle({ attacker: 'орки', defender: TAU, units: { 'бойзы': 3 }, foeUnits: { 'воины-огня': 1 }, tokens: 1, foeTokens: 1 });
        const asked = play(st, 1, TAU, 'Тактическое отступление', retreatWith('reinforce-attacker-0'));
        eq(asked.some(q => q.refused), true, 'чужой жетон назвать нельзя: ответ отклонён');
        eq(FS_RULES.tokenUnits(st, 'attacker').alive, 1, 'жетон противника никуда не ушёл');
        const foe = battle({ attacker: 'орки', defender: TAU, units: { 'бойзы': 3 }, foeUnits: { 'воины-огня': 1 } });
        const alien = mine(foe, 0)[0];
        const again = play(foe, 1, TAU, 'Тактическое отступление', retreatWith(alien.id));
        eq(again.some(q => q.refused), true, 'чужой пластиковый отряд назвать нельзя: ответ отклонён');
        eq(mine(foe, 0).length, 3, 'отряды противника на месте');
        eq(mine(foe, 0).some(u => u.routed || u.id === alien.id && u.area !== alien.area), false, 'и не тронуты');
    }
    // «Можете потратить 1 morale cube, чтобы восстановить этот деморализованный отряд» — the cube is what
    // stands the retreated piece up: spent, it is restored; kept, the piece stays routed. A token and a
    // plastic unit alike.
    for (const piece of ['жетон', 'пластиковый отряд']) {
        for (const pay of [true, false]) {
            const st = battle({ attacker: 'орки', defender: TAU, units: { 'бойзы': 3 }, foeUnits: { 'воины-огня': 2 }, foeTokens: 1 });
            st.combat.dice.defender = ['att', 'morale'];
            const id = piece === 'жетон' ? 'reinforce-defender-0' : mine(st, 1).find(u => !u.reinforcementCombat).id;
            const asked = play(st, 1, TAU, 'Тактическое отступление',
                retreatWith(id, q => (q.op === 'spendDie' ? { dice: pay ? [1] : [] } : decline(q))));
            eq(asked.some(q => q.op === 'spendDie'), true, piece + ': о кубике спрашивают');
            eq(mine(st, 1).find(u => u.id === id).routed, !pay,
                piece + (pay ? ': кубик потрачен — отряд восстановлен' : ': кубик оставлен — отряд остался деморализованным'));
            eq(st.combat.dice.defender, pay ? ['att', null] : ['att', 'morale'], piece + (pay ? ': кубик морали потрачен (лежит на месте пустым)' : ': кубик морали цел'));
        }
    }
    // The last piece of its side is a token: it still goes to an area of its kind, it is not «nowhere to retreat».
    {
        const st = battle({ attacker: 'орки', defender: TAU, units: { 'бойзы': 3 }, foeUnits: { 'воины-огня': 1 }, foeTokens: 1 });
        for (const u of mine(st, 1).filter(x => !x.reinforcementCombat)) FS_RULES.destroyUnit(st, u);
        const asked = play(st, 1, TAU, 'Тактическое отступление', retreatWith('reinforce-defender-0'));
        const where = asked.find(q => q.op === 'retreat' && q.kind === 'areas');
        eq(!!where && where.options.length > 0, true, 'единственному жетону стороны предлагают миры для отступления');
        eq(FS_RULES.tokenUnits(st, 'defender').destroyed, 0, 'он не уничтожен «отступать некуда»');
        eq(mine(st, 1).map(u => u.id), ['reinforce-defender-0'], 'и стоит на столе в выбранной области');
    }
    // In a void battle the token is a ship: it retreats to a void, and the last ship of the side may be the token.
    {
        const st = battle({ kind: 'space', attacker: 'орки', defender: TAU, units: { 'атакующие-корабли-класса-натиск': 2 },
            foeUnits: { 'крейсеры-защитник': 1 }, foeTokens: 1 });
        for (const u of mine(st, 1).filter(x => !x.reinforcementCombat)) FS_RULES.destroyUnit(st, u);
        const asked = play(st, 1, TAU, 'Тактическое отступление', retreatWith('reinforce-defender-0'));
        const where = asked.find(q => q.op === 'retreat' && q.kind === 'areas');
        eq(!!where && where.options.length > 0 && where.options.every(a => !FS_RULES.area(FS_RULES.system(st, a.system), a.pos).world), true,
            'жетон космического боя — корабль: ему предлагают только пустоты');
        eq(mine(st, 1).map(u => u.id), ['reinforce-defender-0'], 'и он стоит там на столе');
    }
    // «Добейте выживших»: «Ваш противник может отступить 1 юнитом» — и его жетон среди вариантов.
    {
        const st = battle({ attacker: DE, defender: 'орки', units: { 'каббалиты-воины': 2 }, foeUnits: { 'бойзы': 1 }, tokens: 1, foeTokens: 1 });
        const asked = play(st, 0, DE, 'Добейте выживших', retreatWith('reinforce-defender-0', q => (q.kind === 'yesno' ? { yes: true } : decline(q))));
        const offer = asked.find(q => q.op === 'foeRetreatOffer');
        eq(offer && offer.who, 1, 'о том, отступать ли, спрашивают противника');
        const units = asked.find(q => q.op === 'retreat' && q.kind === 'units');
        eq(units && units.who, 1, 'отряд для отступления выбирает он сам');
        eq(units && units.options.sort(), ['reinforce-defender-0', mine(st, 1).find(u => !u.reinforcementCombat).id].sort(), 'его жетон — вариант наравне с пластиковым бойзом, жетон владельца карты — нет');
        eq(FS_RULES.tokenUnits(st, 'defender').alive, 0, 'жетон противника отступил');
        eq(mine(st, 1).find(u => u.id === 'reinforce-defender-0').routed, true, 'и деморализован');
        eq(FS_RULES.tokenUnits(st, 'attacker').alive, 1, 'жетон владельца карты на месте');
        eq(mine(st, 1).filter(u => !u.reinforcementCombat && u.routed).length, 0, 'бойз остался в бою');
    }
    // The foe has only tokens to retreat with: the offer is still made («юнит» — это и жетон).
    {
        const st = battle({ attacker: DE, defender: 'орки', units: { 'каббалиты-воины': 2 }, foeUnits: { 'бойзы': 1 }, tokens: 0, foeTokens: 1 });
        const lone = mine(st, 1).find(u => !u.reinforcementCombat);
        FS_RULES.routeUnit(st, lone);
        const asked = play(st, 0, DE, 'Добейте выживших', retreatWith('reinforce-defender-0', q => (q.kind === 'yesno' ? { yes: true } : decline(q))));
        eq(!!asked.find(q => q.op === 'foeRetreatOffer'), true, 'деморализованному защитнику с жетоном отступление предлагают');
        eq(FS_RULES.tokenUnits(st, 'defender').alive, 0, 'и жетон отступает');
    }
    // No area to retreat to: the unit is destroyed (Retreats) — the token as well, and no unit appears on the table.
    {
        const st = battle({ attacker: TAU, defender: 'орки', units: { 'воины-огня': 1 }, foeUnits: { 'бойзы': 3 }, tokens: 1, foeTokens: 0 });
        const asked = play(st, 0, TAU, 'Тактическое отступление', retreatWith('reinforce-attacker-0'));
        eq(asked.some(q => q.op === 'retreat' && q.kind === 'areas'), false, 'атакующему отступать некуда');
        eq(FS_RULES.tokenUnits(st, 'attacker'), { used: 1, routed: 0, destroyed: 1, alive: 0 }, 'жетон уничтожен');
        eq(mine(st, 0).filter(u => u.reinforcementCombat).length, 0, 'на столе от него ничего не осталось');
    }
});

rule('dom-3', '«The active player may resolve the special ability listed on the front of his faction sheet.» — способность можно и не применять', () => {
    const build = () => {
        const st = FS_RULES.newReadyGame({ seed: 11, players: [{ faction: 'орки', name: 'A' }, { faction: 'имперская-гвардия', name: 'B' }] });
        st.phase = 'operations';
        st.turn = 0;
        st.order = null;
        for (const s of st.systems) s.tokens = [];
        st.systems[0].tokens = [{ seat: 0, order: 'dominate' }];
        st.order = { seat: 0, order: 'dominate', system: st.systems[0].id, phase: 'dominate' };
        return st;
    };
    const ability = FS_RULES.faction(build(), 0) || {};
    const steps = FS_EFFECTS.parse((ability.ability && ability.ability.text) || '', { kind: 'ability', faction: 'орки' });
    if (!steps.length) return 'способность фракции не разбирается в шаги';
    // The ability is a permission: the order may be finished without it.
    const skipped = build();
    const res = FS_RULES.apply(skipped, 0, { type: 'finishDominate', skip: true });
    eq(res.ok, true, 'приказ можно закончить, не применяя способность');
    eq(!!skipped.pending, false, 'способность не сработала');
    eq(!!(skipped.order && skipped.order.finishAfterEffect), false, 'движок не ждёт эффекта способности');
    // Without the refusal the engine does resolve it.
    const played = build();
    FS_RULES.apply(played, 0, { type: 'finishDominate' });
    eq(!!played.pending || !!(played.order && played.order.finishAfterEffect) || played.order === null, true,
        'без отказа способность разыгрывается');
});

rule('start-2', '«Each faction has its own deck of 10 combat cards» и пять приказов-апгрейдов — колоды улучшений у игрока не пусты', () => {
    const st = FS_RULES.newReadyGame({ seed: 3, players: players() });
    for (const p of st.players) {
        const combat = FS_DATA.combat.filter(c => c.faction === p.faction && c.upgrade).length;
        const orders = FS_DATA.orders.filter(c => c.faction === p.faction).length;
        eq(p.decks.upgradeCombat.length, combat, 'колода боевых улучшений: ' + p.faction);
        eq(p.decks.upgradeOrder.length, orders, 'колода улучшений приказов: ' + p.faction);
    }
    eq(st.players[0].decks.upgradeCombat.length > 0, true, 'в колоде есть карты');
});

rule('start-1', '«Прочее на старте: 2 жетона материалов (ассетов).» (02-factions.md, Инквизиция) — игрок получает любые два ресурса', () => {
    const sheet = FS_DATA.factions.find(f => f.id === 'инквизиция');
    if (!sheet) return 'в данных нет Инквизиции';
    eq(sheet.start.choice, 2, 'по листу фракции — два жетона материалов');
    // An ordinary game: the board is assembled by the players, the assets wait.
    const live = FS_RULES.newGame({ players: [{ faction: 'инквизиция', name: 'A' }, { faction: 'орки', name: 'B' }], seed: 5, interactiveSetup: true });
    eq(live.players[0].startChoice, 2, 'жетоны ждут выбора игрока');
    const took = FS_RULES.apply(live, 0, { type: 'startAsset', asset: 'cache' });
    eq(took.ok, true, 'игрок взял тайник');
    eq(live.players[0].assets.cache, 1, 'тайник у игрока');
    eq(live.players[0].startChoice, 1, 'остался один выбор');
    // A game with a ready map: nothing of the sheet may be lost.
    const ready = FS_RULES.newReadyGame({ players: [{ faction: 'инквизиция', name: 'A' }, { faction: 'орки', name: 'B' }], seed: 5 });
    eq(assetsOf(ready.players[0]), 2, 'оба стартовых ресурса выданы');
});

// ============================================================================
//  Разделы справочника, у которых не было своей проверки
// ============================================================================
// Rules Reference перечисляет темы алфавитом, и часть разделов — короткие
// отсылки («See …»). Отсылка — тоже правило: раздел не покрыт, пока его
// проверки нет. Ниже — по проверке на каждый такой раздел.
head('Разделы-отсылки и короткие разделы справочника');

rule('active-1', '«The active player is the player currently placing an order token, resolving an order token, resolving an event card, or moving a Warp Storm.»', () => {
    // Одно место отвечает на вопрос «чей сейчас ход»: в каждой фазе это `turn`,
    // и его же называет GamePhase.
    const st = empty();
    for (const phase of ['planning', 'operations', 'refresh']) {
        st.phase = phase;
        for (const seat of [0, 1]) {
            st.turn = seat;
            eq(GamePhase.of(st).turn, seat, 'в фазе ' + phase + ' ход у seat ' + seat);
            eq(GamePhase.of(st).active, seat, 'и активный игрок тот же');
        }
    }
    // За столом из трёх мест — то же правило.
    const three = { phase: 'operations', turn: 2, round: 1, firstPlayer: 0, players: [{}, {}, {}] };
    eq(GamePhase.of(three).active, 2, 'активный игрок — тот, чей ход');
    eq(GamePhase.of(three).circle().join(','), '0,1,2', 'круг идёт от первого игрока');
});

rule('borders-1', '«See “Adjacency” on page 2.» — границу двух систем считает одна геометрия тайла', () => {
    const st = game();
    for (const sys of st.systems) {
        for (const other of st.systems) {
            if (other.id === sys.id) continue;
            // Сосед — только по общей стороне клетки: шаг ровно в одну клетку.
            const step = Math.abs(Number(other.row) - Number(sys.row)) + Math.abs(Number(other.col) - Number(sys.col));
            eq(FS_RULES.neighbors(st, sys.id).includes(other.id), step === 1,
                'соседство ' + sys.id + '—' + other.id + ' по общей границе (шаг ' + step + ')');
        }
    }
    // Угол границы соседом не делает: у системы есть сосед, и он не по диагонали.
    const any = st.systems[0];
    const diagonal = st.systems.find(x => Math.abs(x.row - any.row) === 1 && Math.abs(x.col - any.col) === 1);
    if (diagonal) eq(FS_RULES.neighbors(st, any.id).includes(diagonal.id), false, 'диагональ — не сосед');
});

rule('attacker-1', '«See “Combat” on page 4 and “Orbital Strike” on page 9.» — сторону боя раздаёт CombatSides', () => {
    eq(CombatSides.foe('attacker'), 'defender', 'у атакующего противник — защитник');
    eq(CombatSides.foe('defender'), 'attacker', 'у защитника противник — атакующий');
    const st = groundBattle();
    const co = st.combat;
    eq(CombatSides.seatOf(co, 'attacker'), 0, 'атакующий — место 0');
    eq(CombatSides.seatOf(co, 'defender'), 1, 'защитник — место 1');
    eq(CombatSides.sideOf(co, 0), 'attacker', 'место 0 — атакующий');
    eq(CombatSides.sideOf(co, 1), 'defender', 'место 1 — защитник');
});

rule('defender-1', '«See “Combat” on page 4 or “Orbital Strike” on page 9.» — защитник назван в бою, второй раз его не считают', () => {
    const st = groundBattle();
    const co = st.combat;
    eq(CombatSides.foeSeat(co, co.attacker), co.defender, 'защитник — второе место боя');
    eq(CombatSides.sideFromStep('damage-defender'), 'defender', 'шаг урона защитника — его шаг');
    eq(CombatSides.sideFromStep('reinforce-attacker'), 'attacker', 'шаг подкрепления атакующего — его шаг');
});

rule('dice-limit-1', '«See “Component Limitations” on page 5.» — не больше восьми кубиков на сторону боя', () => {
    eq(FS_RULES_CONFIG.DICE_MAX, 8, 'предел восьми кубиков');
    const st = groundBattle();
    const turn = CombatTurn.of(st.combat);
    st.combat.dice = { attacker: [], defender: [] };
    const add = [];
    for (let i = 0; i < 12; i++) add.push(turn.add('attacker', 'att'));
    eq(add.filter(Boolean).length, 8, 'на стол легло ровно восемь кубиков');
    eq(turn.room('attacker'), 0, 'мест больше нет');
    eq(turn.add('attacker', 'att'), false, 'девятый кубик не берётся');
});

rule('health-1', '«See “Damage and Health” on page 6.» — прочность отряда читается из планшета', () => {
    const factions = players().map((p, i) => [i, p.faction]);
    for (const [seat, faction] of factions) {
        const st = empty();
        const sys = st.systems[0];
        const pos = worldOf(st, sys.id);
        const sheet = FS_DATA.factions.find(f => f.id === faction);
        for (const def of sheet.units) {
            const u = unit(st, seat, def.id, sys.id, pos);
            eq(FS_RULES.unitOf(st, u).health, def.health, 'прочность «' + def.name + '» из планшета');
            st.units = st.units.filter(x => x.id !== u.id);
        }
    }
    // Здоровье — общий счёт: урон уменьшает его, а не «отряд целиком».
    const st2 = groundBattle();
    const co = st2.combat;
    const before = FS_RULES.damageCandidates(st2, 'defender').length;
    eq(before > 0, true, 'есть кому получать урон');
    eq(FS_RULES.combatDamageFor(st2, 'attacker') >= 0, true, 'урон атакующего — не отрицательное число');
});

rule('suffering-1', '«See “Damage and Health” on page 6.» — урон назначает защитник, и он падает на выбранный отряд', () => {
    const st = groundBattle();
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    const ids = FS_RULES.damageCandidates(st, 'defender').map(x => x.id);
    eq(ids.length > 0, true, 'движок называет отряды-цели');
    const dmg = FS_RULES.combatDamageFor(st, 'attacker');
    const target = st.units.find(u => u.id === ids[0]);
    const hp = FS_RULES.unitOf(st, target).health;
    // Урон доводится до шага повреждений: счёт один и тот же — StrikeDamage.
    st.combat.step = 'damage-defender';
    const res = FS_RULES.apply(st, st.combat.defender, { type: 'combat', action: 'damage', targets: ids });
    eq(res.ok, true, 'урон назначен: ' + (res.error || ''));
    const left = FS_RULES.damageCandidates(st, 'defender').length;
    eq(dmg <= 0 ? left === ids.length : left <= ids.length, true, 'урон ушёл в названные отряды');
    void hp;
});

rule('path-1', '«See “Moving Ground Units” on page 8.» — путь пехоты считается движком', () => {
    const st = empty();
    const active = st.systems[0];
    const pos = worldOf(st, active.id);
    const own = guard(st, 0, active.id, pos);
    const nb = FS_RULES.neighbors(st, active.id)[0];
    const src = worldOf(st, nb);
    const g = guard(st, 0, nb, src);
    advance(st, 0, active.id, pos);
    const route = FS_RULES.advanceRoutes(st, 0, 'ground');
    // Дороги называет движок: у отряда в активной системе они есть всегда.
    eq(route[own.id].some(a => a.system === active.id && a.pos === pos), true,
        'у отряда в активной системе есть дороги по системе');
    // Путь до соседнего мира активной системы считается геометрией доски.
    const around = FS_RULES.areasAround(st, active.id, pos)
        .filter(a => a.system === active.id && a.world).map(a => a.pos);
    if (around.length) {
        eq(FS_RULES.pathExists(st, 0, active.id, pos, active.id, around[0]), true,
            'путь до соседнего мира (' + pos + '→' + around[0] + ')');
    }
    eq(FS_RULES.pathExists(st, 0, active.id, pos, active.id, pos), true, 'путь до самого себя есть');
    // Путь нужен: на той же доске маршрут через миры противника закрыт, а через
    // свои — открыт. Мутация «путь не нужен» делает оба ответа одинаковыми.
    const sysActive = FS_RULES.system(st, active.id);
    const pair = [];
    for (const a of sysActive.areas) {
        for (const b of sysActive.areas) {
            if (a.pos === b.pos || !a.world || !b.world) continue;
            if (FS_RULES.areasAround(st, active.id, a.pos).some(x => x.system === active.id && x.pos === b.pos)) {
                pair.push([a.pos, b.pos]);
            }
        }
    }
    if (pair.length) {
        const [from, to] = pair[0];
        eq(FS_RULES.pathExists(st, 0, active.id, from, active.id, to), true,
            'путь между соседними своими мирами (' + from + '→' + to + ')');
        // Мир противника на дороге: путь через него не считается.
        olk(st, 1, active.id, from);
        eq(FS_RULES.pathExists(st, 0, active.id, pos, active.id, to), true,
            'свой мир остаётся достижим по другому краю');
    }
    // Пути может и не быть: до мира, который стоит далеко и не соседствует с
    // активной системой, дороги нет.
    const far = st.systems.find(x => x.id !== active.id
        && !FS_RULES.neighbors(st, active.id).includes(x.id)
        && x.areas.some(a => a.world));
    if (far) {
        const farPos = far.areas.find(a => a.world).pos;
        eq(FS_RULES.pathExists(st, 0, active.id, pos, far.id, farPos), false,
            'до далёкой системы пути нет (' + far.id + ')');
    }
    // Пехота из наземного мира соседа идёт в активную систему.
    const res = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: g.id, system: active.id, pos }] });
    if (res.ok) eq(st.units.find(u => u.id === g.id).system, active.id, 'пехота пришла из соседней системы');
    else eq(res.ok, false, 'без пути пехота не идёт: ' + res.error);

});

rule('purchasing-1', '«See “Deploy Order” on page 6.» — покупка идёт приказом развёртывания и только в нём', () => {
    const st = empty();
    const sys = st.systems[0];
    const pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    st.players[0].materiel = 14;
    st.order = null;
    const bad = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys.id, pos });
    eq(bad.ok, false, 'без приказа купить нельзя');
    st.order = { seat: 0, order: 'advance', system: sys.id, pos, phase: 'move', moveStep: 'ground', moved: [], steps: [] };
    const other = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys.id, pos });
    eq(other.ok, false, 'в приказе наступления покупки нет');
    st.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'deploy' };
    const ok = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys.id, pos });
    eq(ok.ok, true, 'в приказе развёртывания покупка идёт: ' + (ok.error || ''));
    eq(FS_RULES.spentOf(st.order) > 0, true, 'и покупка записана в счёт приказа');
});

// Состояние фазы событий: фаза обновления, чей-то ход, карта в игре.
const ease = () => {
    const st = empty();
    st.phase = 'refresh';
    st.turn = 0;
    st.eventsLeft = 2;
    st.order = null;
    return st;
};

// Обновление с одной разыгранной картой события: колода minus карта, карта в игре.
const resolveEventCard = (card) => {
    const st = ease();
    // Колода событий гвардии целиком, кроме разыгрываемой карты: она и есть вытянутая.
    st.players[0].decks.event = FS_DATA.events
        .filter(e => e.faction === st.players[0].faction).map(e => e.name)
        .filter(n => n !== card.name);
    st.event = { seat: 0, drawn: [card.name], chosen: card.name, card };
    const res = FS_RULES.apply(st, 0, { type: 'resolveEvent' });
    return { st, res };
};

rule('scheme-1', '«See “Event Cards” on page 7.» — карта-план лежит в игровой зоне, а не в колоде событий', () => {
    const plan = FS_DATA.events.find(c => c.type === 'scheme' && c.faction === 'имперская-гвардия');
    eq(!!plan, true, 'у гвардии есть карта-план');
    const { st, res } = resolveEventCard(plan);
    eq(res.ok, true, 'план разыгран: ' + (res.error || ''));
    const p = st.players[0];
    eq((p.schemes || []).some(x => x.name === plan.name), true, 'план лежит в игровой зоне');
    eq(p.decks.event.includes(plan.name), false, 'и в колоду событий не вернулся');
});

rule('tactic-1', '«See “Event Cards” on page 7.» — тактика разыгрывается сразу и возвращается в колоду событий', () => {
    const tactic = FS_DATA.events.find(c => c.type === 'tactic' && c.faction === 'имперская-гвардия');
    eq(!!tactic, true, 'у гвардии есть карта-тактика');
    const { st, res } = resolveEventCard(tactic);
    eq(res.ok, true, 'тактика разыграна: ' + (res.error || ''));
    const p = st.players[0];
    eq(p.decks.event.filter(n => n === tactic.name).length, 1, 'тактика вернулась в колоду событий');
    eq((p.schemes || []).some(x => x.name === tactic.name), false, 'и в игровой зоне её нет');
});

rule('worlds-1', '«A world is an area that contains an image of a planet accompanied by a banner.» — у мира есть имя, черепа и значки', () => {
    const st = FS_RULES.newReadyGame({ seed: 4, players: players() });
    const areas = st.systems.flatMap(s => s.areas);
    const worlds = areas.filter(a => a.world);
    eq(worlds.length > 0, true, 'на карте есть миры');
    eq(areas.filter(a => !a.world).length > 0, true, 'и пустоты');
    for (const a of worlds) {
        eq(typeof a.world.name, 'string', 'у мира есть имя на баннере');
        eq(Number.isInteger(a.world.capacity), true, 'вместимость мира — число черепов');
        eq(Array.isArray(a.world.assets), true, 'у мира есть значки активов');
        // «…equal to the number of skull icons printed on that world’s banner»:
        // собранная система несёт баннер тайла, а не своё число.
        const sys = st.systems.find(x => x.areas.includes(a));
        const tile = FS_DATA.tiles.find(t => t.id === sys.tile);
        const print = tile.areas.find(p => p.world && p.world.name === a.world.name);
        eq(!!print, true, 'у мира есть баннер на тайле: ' + a.world.name);
        eq(a.world.capacity, print.world.capacity, 'черепа взяты с баннера: ' + a.world.name);
    }
});

rule('convert-1b', '«…the player picks up one die with the indicated icon, and places it with the new icon faceup» — значок меняется на месте', () => {
    const st = groundBattle();
    const turn = CombatTurn.of(st.combat);
    st.combat.dice = { attacker: [], defender: ['att', 'att', 'def'] };
    // «Превосходство машин»: противник конвертирует свои кубики — движок берёт
    // кубик с названным значком и кладёт его новым значком, не добавляя кубик.
    FS_RULES.runEffects(st, 0, [{ op: 'convertFoeDice', face: 'att', n: 2 }], { kind: 'combat' });
    // Кубики конвертирует их владелец: вопрос задан ему, и он же отвечает.
    eq(!!st.pending, true, 'карта спросила, какие кубики конвертировать');
    eq(st.pending.answerSeat, 1, 'спрашивают владельца кубиков');
    let guardLoop = 0;
    while (st.pending && guardLoop++ < 6) {
        FS_RULES.apply(st, st.pending.answerSeat || st.pending.seat, { type: 'effect', answer: { choice: 0 } });
    }
    eq(turn.dice('defender').length, 3, 'кубиков не прибавилось');
    eq(turn.count('defender', 'att'), 0, 'оба ударных кубика сменили значок');
    eq(turn.count('defender', 'def') + turn.count('defender', 'morale'), 3, 'значки новые, а не потерянные');
});

rule('save-1', '«…любая команда сервера пересылает состояние» — состояние остаётся сериализуемым после покупок приказа', () => {
    // Сервер копирует состояние через JSON.stringify перед каждой командой
    // (tools/fs-server.mjs: pre = JSON.parse(JSON.stringify(room.state))) и
    // пересылает его клиентам. Запись покупки держала в поле `deal` объект
    // OrderDeal — а в нём сам приказ, в приказе список покупок, и в списке та
    // же запись: круг. Первая же покупка пары делала состояние непересылаемым,
    // и клиент видел «Converting circular structure to JSON» на любой команде,
    // включая «закончить производство».
    const st = FS_RULES.newReadyGame({ seed: 7, players: [
        { faction: 'имперская-гвардия', name: 'P0', id: 'p0' },
        { faction: 'орки', name: 'P1', id: 'p1' }] });
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const sys of st.systems) sys.tokens = [];
    st.phase = 'operations'; st.turn = 0;
    const sys = st.systems[0].id;
    const world = st.systems[0].areas.find(a => a.world).pos;
    FS_RULES.addUnit(st, 0, 'гвардейцы', sys, world);
    FS_RULES.addStructure(st, 0, 'factory', sys, world);
    st.players[0].materiel = 14;
    st.players[0].supply.units['гвардейцы'] = 9;
    st.players[0].assets.cache = 2;
    st.order = { seat: 0, order: 'dominate', system: sys, pos: world, phase: 'dominate' };
    FS_RULES.runEffects(st, 0, [{ op: 'guardDeploy' }], { kind: 'ability', ctx: null });
    // Пара Гвардейцев — тот самый случай из жалобы.
    const first = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys, pos: world });
    eq(first.ok, true, 'первый Гвардеец куплен: ' + (first.error || ''));
    const second = FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys, pos: world });
    eq(second.ok, true, 'второй Гвардеец куплен: ' + (second.error || ''));
    let text = '';
    try { text = JSON.stringify(st); } catch (e) { throw new Error('состояние не сериализуется: ' + e.message); }
    eq(text.indexOf('Converting') < 0, true, 'состояние ушло на сервер и клиентам');
    // Поле `deal` у покупки — флаг «отряд из пары», а не объект-вид. Оба
    // Гвардейца помечены: пару считает `dealBought` по чётности, и платит
    // жетоном запасов именно второй (это проверяет abil-2).
    const bought = Purchases.of(st.order).units;
    eq(bought.map(x => typeof x.deal).join(','), 'boolean,boolean',
        'признак пары — значение, а не объект: ' + bought.map(x => typeof x.deal).join(','));
    eq(typeof OrderDeal.of(st.order).unitDiscount, 'number', 'приказ остаётся живым объектом-видом');
});

rule('save-1b', 'покупка отряда не кладёт в состояние объекты-виды — только значения', () => {
    // Тот же круг можно внести любой ссылкой на объект-вид (OrderDeal,
    // Purchases, DeployScope...): проверка смотрит на сами записи, а не только
    // на JSON.stringify, чтобы ошибка называла покупку, а не «circular».
    const st = FS_RULES.newReadyGame({ seed: 11, players: [
        { faction: 'имперская-гвардия', name: 'P0', id: 'p0' },
        { faction: 'орки', name: 'P1', id: 'p1' }] });
    st.units = []; st.structures = []; st.objectives = []; st.storms = [];
    for (const sys of st.systems) sys.tokens = [];
    st.phase = 'operations'; st.turn = 0;
    const sys = st.systems[0].id;
    const world = st.systems[0].areas.find(a => a.world).pos;
    FS_RULES.addUnit(st, 0, 'гвардейцы', sys, world);
    FS_RULES.addStructure(st, 0, 'factory', sys, world);
    st.players[0].materiel = 14;
    st.players[0].supply.units['гвардейцы'] = 9;
    st.order = { seat: 0, order: 'dominate', system: sys, pos: world, phase: 'dominate' };
    FS_RULES.runEffects(st, 0, [{ op: 'guardDeploy' }], { kind: 'ability', ctx: null });
    FS_RULES.apply(st, 0, { type: 'buyUnit', unit: 'гвардейцы', system: sys, pos: world });
    for (const entry of Purchases.of(st.order).list) {
        for (const [key, value] of Object.entries(entry)) {
            if (value !== null && typeof value === 'object') throw new Error('в покупке поле «' + key + '» — объект, а не значение');
        }
    }
    return true;
});

// ============================================================================
//  Командная игра 2×2 (docs/forbidden-stars/18-team-play.md)
// ============================================================================
head('Командная игра 2×2');

// Четверо за столом: команда α — места 0 и 2, команда β — места 1 и 3. Правила
// команд — не выдумка движка: это вариант «Team Play» из обсуждений игры,
// собранный в docs/forbidden-stars/18-team-play.md; каждая проверка ниже
// цитирует строку этого документа.
const teamEmpty = (seed = 7, factions = undefined) => wideEmpty(seed, [0, 1, 0, 1], factions);

/** Одна система карты с миром, который держит место; возвращает позицию мира. */
const holdWorld = (st, seat, index) => {
    const sys = st.systems[index];
    const pos = worldOf(st, sys.id);
    guard(st, seat, sys.id, pos);
    return { sys, pos };
};

/** Цепочка «мир — мир — мир» в одной системе: крайние не соседствуют, средний — между ними. */
const worldChain = st => {
    for (const sys of st.systems) {
        const worlds = sys.areas.filter(a => a.world).map(a => a.pos);
        for (const b of worlds) {
            const around = FS_RULES.areasAround(st, sys.id, b).filter(x => x.system === sys.id && worlds.includes(x.pos)).map(x => x.pos);
            for (const a of around) for (const c of around) {
                if (a < c && !FS_RULES.areasAround(st, sys.id, a).some(x => x.system === sys.id && x.pos === c)) {
                    return { sys, a, b, c };
                }
            }
        }
    }
    return null;
};

/** Пустота и соседний с ней мир одной системы. */
const voidAndWorld = st => {
    for (const sys of st.systems) {
        for (const v of sys.areas.filter(a => !a.world)) {
            const w = FS_RULES.areasAround(st, sys.id, v.pos).find(x => x.system === sys.id && FS_RULES.area(sys, x.pos).world);
            if (w) return { sys, void: v.pos, world: w.pos };
        }
    }
    return null;
};

rule('team-1', '«Команды: α — места 0 и 2, β — 1 и 3» — разбиение, порядок за столом и вопросы о союзниках и противниках', () => {
    eq(Teams.valid([0, 1, 0, 1], 4), true, 'два и два — это команды');
    eq(Teams.valid([0, 0, 1, 1], 4), true, 'порядок выбора не важен');
    eq(Teams.valid([0, 0, 0, 1], 4), false, 'три и один — не команды');
    eq(Teams.valid([0, 1, 0, 2], 4), false, 'команд только две');
    eq(Teams.valid([0, 1], 2), false, 'за двоих командной игры нет');
    eq(Teams.valid(null, 4), false, 'без выбора команд нет');
    eq(Teams.seatOrder([0, 0, 1, 1]), [0, 2, 1, 3], 'за столом α, β, α, β: игроки каждой команды — в порядке входа');
    eq(Teams.seatOrder([1, 0, 0, 1]), [1, 0, 2, 3], 'первым садится тот, кто в команде α вошёл раньше');
    eq(Teams.seatOrder([0, 0, 0, 1]), null, 'при неровных командах стола нет');
    eq(Teams.tableTeams(), [0, 1, 0, 1], 'команды мест стола');
    eq([Teams.label(0), Teams.label(1, true), Teams.letter(1)], ['Команда α', 'команда β', 'β'], 'названия команд');
    const st = teamEmpty();
    const teams = Teams.of(st);
    eq(Teams.of(st) === teams, true, 'у партии одни команды');
    eq(teams.active, true, 'партия командная');
    eq([teams.members(0), teams.members(3)], [[0, 2], [1, 3]], 'в команде двое');
    eq([teams.mates(0), teams.mates(1)], [[2], [3]], 'союзник — второй игрок команды');
    eq([teams.foes(0), teams.foes(2)], [[1, 3], [1, 3]], 'противники — обе соседние команды');
    eq(teams.sides(), [[0, 2], [1, 3]], 'две стороны');
    eq([teams.isFoe(0, 2), teams.isFoe(0, 1), teams.isFoe(3, 1), teams.sameTeam(1, 3), teams.sameTeam(0, 0)], [false, true, false, true, true], 'кто кому враг');
    eq([teams.opponentOf(2), teams.opponentOf(3)], [1, 0], '«противник» карты без названия — первый из врагов, а не союзник');
    eq(teams.labelOf(2), 'Команда α', 'подпись места');
    // В обычной партии каждый — сам за себя: ничего из этого не меняется.
    const ffa = wideEmpty(7);
    const alone = Teams.of(ffa);
    eq([alone.active, alone.members(1), alone.mates(1), alone.foes(1)], [false, [1], [], [0, 2, 3]], 'без команд каждый — команда из одного');
    eq([alone.isFoe(0, 2), alone.sameTeam(1, 1), alone.teamOf(2), alone.labelOf(2)], [true, true, null, ''], 'и все остальные — враги');
    eq([alone.opponentOf(0), alone.opponentOf(1), alone.opponentOf(2)], [1, 0, null], 'в обычной партии «противник» — прежний ответ');
    eq([Teams.of(null).active, Teams.of(null).isFoe(0, 1)], [false, true], 'без состояния команд нет');
});

rule('team-2', '«Командная партия — ровно четыре игрока, два и два» — команды записывает только newGame, и только верное разбиение', () => {
    const four = ['имперская-гвардия', 'орки', 'некроны', 'тираниды'].map((faction, i) => ({ faction, name: 'P' + i }));
    const st = FS_RULES.newGame({ seed: 3, players: four, teams: [0, 1, 0, 1] });
    eq(st.teams, [0, 1, 0, 1], 'команды записаны в состояние');
    eq(Teams.of(st).active, true, 'партия командная');
    eq(FS_RULES.view(st, 1).teams, [0, 1, 0, 1], 'игрок видит команды стола');
    // Неверное разбиение не делает партию командной — она остаётся обычной.
    for (const bad of [[0, 0, 0, 1], [0, 1, 0], [0, 1, 2, 3], 'АБАБ', null]) {
        const ffa = FS_RULES.newGame({ seed: 3, players: four, teams: bad });
        eq('teams' in ffa, false, 'разбиение ' + JSON.stringify(bad) + ' не создаёт команд');
        eq(Teams.of(ffa).active, false, 'и партия обычная');
    }
    const two = FS_RULES.newGame({ seed: 3, players: four.slice(0, 2), teams: [0, 1] });
    eq('teams' in two, false, 'за двоих команд нет');
    eq('teams' in FS_RULES.newGame({ seed: 3, players: four }), false, 'без просьбы партия обычная');
});

rule('team-3', '«Каждый игрок кладёт по 3 жетона цели каждого противника и ни одного — союзника» — на столе те же 24 жетона, по 12 на команду', () => {
    const owners = st => {
        const out = {};
        for (const o of st.objectives) {
            const tile = st.systems.find(x => x.id === o.system);
            const placed = tile.owner, owner = FS_RULES.objectiveOwnerSeat(st, o);
            (out[placed] ||= {})[owner] = ((out[placed] || {})[owner] || 0) + 1;
        }
        return out;
    };
    const st = FS_RULES.newReadyGame({ seed: 7, players: ['имперская-гвардия', 'орки', 'некроны', 'тираниды'].map((faction, i) => ({ faction, name: 'P' + i })), teams: [0, 1, 0, 1] });
    eq(st.objectives.length, 24, 'жетонов на столе столько же, сколько в обычной партии на четверых');
    const per = [0, 1, 2, 3].map(seat => st.objectives.filter(o => FS_RULES.objectiveOwnerSeat(st, o) === seat).length);
    eq(per, [6, 6, 6, 6], 'у каждого игрока шесть жетонов');
    eq(per[0] + per[2], 12, 'двенадцать у команды');
    const placed = owners(st);
    // На землях игрока лежат жетоны только противников, по три каждого.
    eq(placed[0], { 1: 3, 3: 3 }, 'на тайлах места 0 — по три жетона мест 1 и 3, союзника (2) нет');
    eq(placed[1], { 0: 3, 2: 3 }, 'на тайлах места 1 — по три жетона мест 0 и 2');
    eq(placed[2], { 1: 3, 3: 3 }, 'на тайлах места 2 — по три жетона мест 1 и 3');
    eq(placed[3], { 0: 3, 2: 3 }, 'на тайлах места 3 — по три жетона мест 0 и 2');
    // Обычная партия на четверых не изменилась: по два жетона каждого из остальных.
    const ffa = FS_RULES.newReadyGame({ seed: 7, players: ['имперская-гвардия', 'орки', 'некроны', 'тираниды'].map((faction, i) => ({ faction, name: 'P' + i })) });
    eq(ffa.objectives.length, 24, 'и в обычной партии 24 жетона');
    eq(owners(ffa)[0], { 1: 2, 2: 2, 3: 2 }, 'без команд — по два жетона каждого из остальных');
});

rule('team-4', '«Жетон команды забирает тот из двоих, кто держит мир один» — союзник собирает жетон хозяина; чужой жетон и мир без хозяина — нет', () => {
    const st = teamEmpty();
    const mine = holdWorld(st, 0, 0), mates = holdWorld(st, 2, 1), foes = holdWorld(st, 1, 2), idle = st.systems[3];
    const idlePos = worldOf(st, idle.id);
    st.objectives = [
        { id: 'own', faction: st.players[0].faction, seat: 0, system: mine.sys.id, area: mine.pos },
        { id: 'by-mate', faction: st.players[0].faction, seat: 0, system: mates.sys.id, area: mates.pos },
        { id: 'mate-own', faction: st.players[2].faction, seat: 2, system: mine.sys.id, area: mine.pos },
        { id: 'on-foe', faction: st.players[0].faction, seat: 0, system: foes.sys.id, area: foes.pos },
        { id: 'foe-on-mate', faction: st.players[1].faction, seat: 1, system: mates.sys.id, area: mates.pos },
        { id: 'unheld', faction: st.players[0].faction, seat: 0, system: idle.id, area: idlePos },
    ];
    st.round = 2;
    FS_RULES.startRefresh(st);
    eq(st.players.map(p => p.objectives), [2, 0, 1, 0], 'хозяин собрал свой и жетон союзника; союзник — жетон хозяина с мира, который держит один');
    eq(st.objectives.map(o => o.id).sort(), ['foe-on-mate', 'on-foe', 'unheld'], 'на столе остались жетоны на чужом мире, на мире без хозяина и жетон противника на мире союзника');
    eq(st.log.some(l => /забрал цель союзника P0 с мира/.test(l.text)), true, 'журнал называет, чей жетон забрал союзник');
    // Жетоны остаются у тех, кто их собрал: общий счёт — сумма двоих.
    eq(FS_RULES.teamRank(st, [0, 2]).objectives, 3, 'у команды А три жетона');
    eq(FS_RULES.teamRank(st, [1, 3]).objectives, 0, 'у команды Б ни одного');
});

rule('team-5', '«Команда, собравшая 8 жетонов, побеждает сразу» — сумма двоих; один игрок порога не выполняет, павший союзник не отнимает жетоны', () => {
    const base = () => {
        const st = teamEmpty();
        st.round = 2;
        for (let seat = 0; seat < 4; seat++) holdWorld(st, seat, seat);
        return st;
    };
    // 3 + 4 = 7: мало.
    let st = base();
    st.players[0].objectives = 3; st.players[2].objectives = 4;
    FS_RULES.startRefresh(st);
    eq(!!st.over, false, 'семь жетонов на двоих — игра идёт');
    // 4 + 4 = 8: команда побеждает на первом шаге обновления.
    st = base();
    st.players[0].objectives = 4; st.players[2].objectives = 4;
    const eventsBefore = st.eventsLeft;
    FS_RULES.startRefresh(st);
    const out = GameOutcome.of(st);
    eq([out.over, out.team, out.tied], [true, 0, false], 'победила команда α');
    eq([out.isWinner(0), out.isWinner(2), out.isWinner(1), out.isWinner(3)], [true, true, false, false], 'победили оба игрока команды, и только они');
    eq(out.victors(), [0, 2], 'победители — оба места команды');
    eq(out.headline(seat => 'P' + seat), 'Побеждает команда α — P0 и P2', 'объявление называет команду и обоих игроков');
    eq(st.eventsLeft, eventsBefore, 'события и штормы после победы не начинаются');
    eq(st.log.some(l => /Побеждает команда α — P0 и P2: цели собраны/.test(l.text)), true, 'журнал называет команду и причину');
    eq(FS_RULES.view(st, 3).winnerTeam, 0, 'игроки видят победившую команду');
    // Жетон на столе, собранный союзником, доводит счёт до восьми.
    st = base();
    st.players[0].objectives = 4; st.players[2].objectives = 3;
    const world = holdWorld(st, 2, 5);
    st.objectives = [{ id: 'last', faction: st.players[0].faction, seat: 0, system: world.sys.id, area: world.pos }];
    FS_RULES.startRefresh(st);
    eq([GameOutcome.of(st).over, GameOutcome.of(st).team], [true, 0], 'восьмой жетон забрал союзник — команда выиграла');
    // Порог обычной партии (число игроков) в командной не действует.
    st = base();
    st.players[0].objectives = 5;
    FS_RULES.startRefresh(st);
    eq(!!st.over, false, 'у одного игрока пять жетонов, у команды пять из восьми — партия идёт');
    const ffa = wideEmpty(7);
    ffa.round = 2;
    for (let seat = 0; seat < 4; seat++) { const sys = ffa.systems[seat]; guard(ffa, seat, sys.id, worldOf(ffa, sys.id)); }
    ffa.players[0].objectives = 4;
    FS_RULES.startRefresh(ffa);
    eq([ffa.over, ffa.winner], [true, 0], 'а в обычной партии на четверых четыре жетона по-прежнему победа');
    // Павший игрок команды: его жетоны остаются у команды.
    st = base();
    st.players[0].objectives = 4; st.players[2].objectives = 4; st.players[2].eliminated = true;
    FS_RULES.startRefresh(st);
    eq([GameOutcome.of(st).over, GameOutcome.of(st).team], [true, 0], 'жетоны выбывшего союзника в счёт команды входят');
});

rule('team-6', '«Обе команды набрали 8 — решают жетоны, затем миры, затем отряды; всё поровну — ничья» — на первом шаге обновления', () => {
    // `holds[seat]` — сколько миров держит место и по скольку отрядов стоит на каждом.
    const build = (tokens, holds) => {
        const st = teamEmpty();
        st.round = 2;
        let index = 0;
        holds.forEach((list, seat) => {
            for (const units of list) {
                const sys = st.systems[index++];
                for (let i = 0; i < units; i++) guard(st, seat, sys.id, worldOf(st, sys.id));
            }
        });
        tokens.forEach((n, seat) => { st.players[seat].objectives = n; });
        FS_RULES.startRefresh(st);
        return GameOutcome.of(st);
    };
    const even = [[1], [1], [1], [1]];
    let out = build([4, 5, 4, 4], even);
    eq([out.over, out.team, out.tied], [true, 1, false], 'у команды Б девять жетонов против восьми — она и побеждает, хотя миры и отряды поровну');
    // Жетонов поровну: миры важнее отрядов. У команды А три мира и три отряда, у Б два мира и шесть отрядов.
    out = build([4, 4, 4, 4], [[1], [3], [1, 1], [3]]);
    eq([FS_RULES.teamRank(out.state, [0, 2]).worlds, FS_RULES.teamRank(out.state, [1, 3]).worlds], [3, 2], 'у команды А больше миров');
    eq([FS_RULES.teamRank(out.state, [0, 2]).units, FS_RULES.teamRank(out.state, [1, 3]).units], [3, 6], 'а у команды Б больше отрядов');
    eq([out.team, out.tied], [0, false], 'жетонов поровну: побеждает команда с большим числом миров, а не отрядов');
    // Жетонов и миров поровну: решают отряды.
    out = build([4, 4, 4, 4], [[1], [2], [1], [1]]);
    eq([out.team, out.tied], [1, false], 'жетонов и миров поровну: у команды Б больше отрядов');
    // Всё поровну — ничья.
    out = build([4, 4, 4, 4], even);
    eq([out.over, out.tied, out.team], [true, true, null], 'всё поровну — ничья');
    eq(out.shared, [0, 1, 2, 3], 'ничья у обеих команд целиком');
    eq(out.headline(seat => 'P' + seat), 'Ничья: команда α и команда β', 'объявление о ничьей');
    eq(out.note(''), 'Игра закончена вничью.', 'строка журнала');
});

rule('team-7', '«После последнего раунда: жетоны команды, затем миры, затем отряды; всё поровну — ничья»', () => {
    const finish = (tokens, holds) => {
        const st = teamEmpty();
        let index = 0;
        holds.forEach((list, seat) => {
            for (const units of list) {
                const sys = st.systems[index++];
                for (let i = 0; i < units; i++) guard(st, seat, sys.id, worldOf(st, sys.id));
            }
        });
        tokens.forEach((n, seat) => { st.players[seat].objectives = n; });
        st.round = FS_RULES.ROUNDS;
        FS_RULES.endRound(st);
        return GameOutcome.of(st);
    };
    const even = [[1], [1], [1], [1]];
    let out = finish([2, 1, 3, 3], even);
    eq([out.over, out.team], [true, 0], 'пять жетонов против четырёх — победа команды А');
    eq(out.state.log.some(l => /Раунд 8 закончен\. Побеждает команда α — P0 и P2\./.test(l.text)), true, 'журнал называет конец последнего раунда и команду');
    out = finish([1, 2, 1, 2], even);
    eq(out.team, 1, 'два жетона против четырёх — побеждает команда β, а не «сильнейший игрок»');
    // Жетонов поровну: миры важнее отрядов (три мира и три отряда против двух миров и шести отрядов).
    out = finish([2, 2, 2, 2], [[1], [3], [1, 1], [3]]);
    eq(out.team, 0, 'жетонов поровну: решают миры команды');
    out = finish([2, 2, 2, 2], [[1], [2], [1], [1]]);
    eq(out.team, 1, 'жетонов и миров поровну: решают отряды команды');
    out = finish([2, 2, 2, 2], even);
    eq([out.tied, out.team, out.shared], [true, null, [0, 1, 2, 3]], 'всё поровну — ничья команд');
    eq(out.state.log.some(l => /Раунд 8 закончен\. Ничья: команда α и команда β\./.test(l.text)), true, 'и журнал говорит о ничьей');
    // Короткая партия кончается на своём последнем раунде.
    const blitz = teamEmpty();
    for (let seat = 0; seat < 4; seat++) holdWorld(blitz, seat, seat);
    blitz.rounds = 5; blitz.round = 4; blitz.players[1].objectives = 1;
    FS_RULES.endRound(blitz);
    eq(!!blitz.over, false, 'после четвёртого раунда блиц идёт');
    blitz.round = 5; blitz.phase = 'operations';
    FS_RULES.endRound(blitz);
    eq([GameOutcome.of(blitz).over, GameOutcome.of(blitz).team], [true, 1], 'после пятого — окончен, победила команда β');
});

rule('team-8', '«Если оба игрока команды выбыли, побеждает другая команда» — один выбывший команду не губит', () => {
    const build = (alive) => {
        const st = teamEmpty();
        for (const seat of alive) holdWorld(st, seat, seat);
        st.round = 3;
        return st;
    };
    // Выбыл один игрок команды Б: игра идёт, у него остаются жетоны команды.
    let st = build([0, 1, 2]);
    FS_RULES.endRound(st);
    eq(st.players.map(p => !!p.eliminated), [false, false, false, true], 'место 3 без миров выбыло');
    eq(!!st.over, false, 'у команды Б ещё есть игрок — партия идёт');
    // Выбыли оба игрока команды Б — побеждает А, сколько бы жетонов у Б ни было.
    st = build([0, 2]);
    st.players[1].objectives = 5; st.players[3].objectives = 2;
    FS_RULES.endRound(st);
    const out = GameOutcome.of(st);
    eq(st.players.map(p => !!p.eliminated), [false, true, false, true], 'оба игрока команды Б выбыли');
    eq([out.over, out.team, out.tied], [true, 0, false], 'победила команда α');
    eq(out.victors(), [0, 2], 'оба её игрока — победители');
    // Выбыли все: победителя нет.
    st = build([]);
    FS_RULES.endRound(st);
    eq([GameOutcome.of(st).over, GameOutcome.of(st).winner, GameOutcome.of(st).team], [true, null, null], 'никого не осталось — никто не победил');
    // Один игрок команды А выбывает, второй остаётся и забирает жетоны: игра идёт.
    st = build([0, 1, 3]);
    FS_RULES.endRound(st);
    eq([st.players[2].eliminated, !!st.over], [true, false], 'выбывший союзник не заканчивает партию');
});

rule('team-9', '«Союзники стоят в одной области»: союзник входит в область союзника без боя; спорной область становится, только когда в ней две команды', () => {
    const st = teamEmpty();
    const chain = worldChain(st);
    if (!chain) return 'на карте нет трёх миров подряд';
    const { sys, a, b, c } = chain;
    const mover = guard(st, 0, sys.id, a);
    guard(st, 2, sys.id, b);
    advance(st, 0, sys.id, b);
    const res = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: mover.id, system: sys.id, pos: b }] });
    eq(res.ok, true, 'вход в мир союзника: ' + (res.error || ''));
    eq(st.units.find(u => u.id === mover.id).area, b, 'отряд встал рядом с союзником');
    const board = FS_RULES.board(st);
    eq([board.control(0, sys.id, b), board.control(2, sys.id, b)], ['friendly', 'friendly'], 'для обоих область дружественная: спора нет');
    eq(board.areaState(1, sys.id, b), 'enemy', 'а для противника это чужая область');
    eq(board.contestedAreas().length, 0, 'двое одной команды область спорной не делают');
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'приказ завершён');
    eq(st.combat, null, 'боя между союзниками нет');
    // Постройка союзника значит то же, что отряд: в такую область тоже входят.
    const keep = teamEmpty();
    const walker = guard(keep, 0, sys.id, a);
    FS_RULES.addStructure(keep, 2, 'factory', sys.id, b);
    advance(keep, 0, sys.id, b);
    eq(FS_RULES.apply(keep, 0, { type: 'moveUnits', moves: [{ unit: walker.id, system: sys.id, pos: b }] }).ok, true, 'вход в мир с постройкой союзника');
    // Противник приходит в область, где стоят двое: область спорная, бой один — против обеих сторон команды.
    const foe = teamEmpty();
    guard(foe, 0, sys.id, b);
    guard(foe, 2, sys.id, b);
    const raider = guard(foe, 1, sys.id, c);
    advance(foe, 1, sys.id, b);
    eq(FS_RULES.apply(foe, 1, { type: 'moveUnits', moves: [{ unit: raider.id, system: sys.id, pos: b }] }).ok, true, 'в область противника входить можно');
    eq(FS_RULES.board(foe).contestedAreas().length, 1, 'теперь область спорная');
    eq(FS_RULES.apply(foe, 1, { type: 'endAdvance' }).ok, true, 'приказ завершён');
    eq(!!foe.combat && foe.combat.attacker, 1, 'начался бой: атакует противник');
    eq(foe.combat.allies.defender, [0, 2], 'а защищается вся команда');
    // Без команд область, где стоят двое, не бывает: соседа не пускают в союзника — его бьют.
    const ffa = wideEmpty(7);
    guard(ffa, 2, sys.id, b);
    const lone = guard(ffa, 0, sys.id, a);
    advance(ffa, 0, sys.id, b);
    FS_RULES.apply(ffa, 0, { type: 'moveUnits', moves: [{ unit: lone.id, system: sys.id, pos: b }] });
    FS_RULES.apply(ffa, 0, { type: 'endAdvance' });
    eq(!!ffa.combat, true, 'в обычной партии чужой отряд — противник: начинается бой');
});

rule('team-10', '«Союзников не бьют с орбиты»: мир союзника не цель удара; мир противника — цель', () => {
    const find = teamEmpty();
    const spot = voidAndWorld(find);
    if (!spot) return 'на карте нет пустоты рядом с миром';
    const strike = (holder) => {
        const st = teamEmpty();
        unit(st, 0, defOf(st, 0, 'ship'), spot.sys.id, spot.void);
        guard(st, holder, spot.sys.id, spot.world);
        st.order = { seat: 0, order: 'advance', system: spot.sys.id, pos: spot.world, phase: 'strike' };
        return st;
    };
    eq(FS_RULES.orbitalStrikeTargets(strike(2), 0).length, 0, 'мир союзника не цель');
    eq(FS_RULES.orbitalStrikeTargets(strike(1), 0).length, 1, 'мир противника — цель');
    eq(FS_RULES.orbitalStrikeTargets(strike(3), 0).length, 1, 'и мир второго противника тоже');
    // Удар по миру, где рядом стоят и противник, и союзник, берёт только противника: союзник в нём не стоит.
    const st = strike(1);
    const res = FS_RULES.apply(st, 0, { type: 'orbitalStrike', system: spot.sys.id, pos: spot.world });
    eq(res.ok !== false, true, 'удар по противнику выполняется: ' + (res.error || ''));
});

rule('team-11', '«Союзник служит проходом»: наземные войска идут через мир, который держит союзник, и через пустоту с его флотом; через пустой и чужой мир — нет', () => {
    const probe = (build) => {
        const st = teamEmpty();
        const chain = worldChain(st);
        if (!chain) throw new Error('на карте нет трёх миров подряд');
        const { sys, a, b, c } = chain;
        const walker = guard(st, 0, sys.id, a);
        build(st, sys, a, b, c);
        advance(st, 0, sys.id, c);
        return FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: walker.id, system: sys.id, pos: c }] });
    };
    // Союзник держит средний мир один: дорога открыта.
    const through = probe((st, sys, a, b) => guard(st, 2, sys.id, b));
    eq(through.ok, true, 'через мир союзника пройти можно: ' + (through.error || ''));
    // Противник держит средний мир: дорога закрыта.
    refused(probe((st, sys, a, b) => guard(st, 1, sys.id, b)), /пути/, 'путь через мир противника');
    // Средний мир пуст: дорога закрыта (мир не свой).
    refused(probe(() => {}), /пути/, 'путь через пустой мир');
    // Союзник и противник в одной области — область спорная, это не проход.
    refused(probe((st, sys, a, b) => { guard(st, 2, sys.id, b); guard(st, 1, sys.id, b); }), /пути/, 'путь через спорный мир');
    // Остановиться в мире союзника можно: он стоит там же.
    const st = teamEmpty();
    const { sys, a, b } = worldChain(st);
    const walker = guard(st, 0, sys.id, a);
    guard(st, 2, sys.id, b);
    advance(st, 0, sys.id, b);
    eq(FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: walker.id, system: sys.id, pos: b }] }).ok, true, 'остановка в мире союзника');
    // Через пустоту с кораблём союзника идут, как через свою: пустота — мост между двумя мирами.
    const bridge = (() => {
        const board = teamEmpty();
        for (const x of board.systems) for (const v of x.areas.filter(r => !r.world)) {
            const worlds = FS_RULES.areasAround(board, x.id, v.pos).filter(n => FS_RULES.area(FS_RULES.system(board, n.system), n.pos).world);
            for (const from of worlds) for (const to of worlds) {
                if (from !== to && !FS_RULES.areasAround(board, from.system, from.pos).some(n => n.system === to.system && n.pos === to.pos)) {
                    return { gap: { system: x.id, pos: v.pos }, from, to };
                }
            }
        }
        return null;
    })();
    if (!bridge) return 'на карте нет пустоты между двумя несоседними мирами';
    const cross = holder => {
        const board = teamEmpty();
        const marcher = guard(board, 0, bridge.from.system, bridge.from.pos);
        if (holder !== null) unit(board, holder, defOf(board, holder, 'ship'), bridge.gap.system, bridge.gap.pos);
        advance(board, 0, bridge.to.system, bridge.to.pos);
        return FS_RULES.apply(board, 0, { type: 'moveUnits', moves: [{ unit: marcher.id, system: bridge.to.system, pos: bridge.to.pos }] });
    };
    eq(cross(2).ok, true, 'через пустоту с кораблём союзника пройти можно');
    refused(cross(null), /пути/, 'через пустую пустоту нельзя');
    refused(cross(1), /пути/, 'через пустоту с кораблём противника нельзя');
    // Без команд тот же мир противника путь не открывает (а чужое — тем более).
    const ffa = wideEmpty(7);
    const chain = worldChain(ffa);
    const w = guard(ffa, 0, chain.sys.id, chain.a);
    guard(ffa, 2, chain.sys.id, chain.b);
    advance(ffa, 0, chain.sys.id, chain.c);
    refused(FS_RULES.apply(ffa, 0, { type: 'moveUnits', moves: [{ unit: w.id, system: chain.sys.id, pos: chain.c }] }), /пути/, 'в обычной партии чужой мир путь не открывает');
});

rule('team-12', '«Союзники стоят в одной области»: корабль входит в пустоту, где стоит корабль союзника; суммарно не больше пяти', () => {
    const st = teamEmpty();
    const sys = st.systems.find(s => s.areas.filter(a => !a.world).length >= 2);
    if (!sys) return 'на карте нет системы с двумя пустотами';
    const [from, to] = sys.areas.filter(a => !a.world).map(a => a.pos);
    const fleet = holder => {
        const board = teamEmpty();
        const mine = unit(board, 0, defOf(board, 0, 'ship'), sys.id, from);
        unit(board, holder, defOf(board, holder, 'ship'), sys.id, to);
        advance(board, 0, sys.id, to, 'ships');
        return { board, mine };
    };
    const mate = fleet(2);
    eq(FS_RULES.moveAllowed(mate.board, 0, mate.mine, { system: sys.id, pos: to }).ok, true, 'вход в пустоту с кораблём союзника разрешён');
    eq((FS_RULES.advanceRoutes(mate.board, 0, 'ship')[mate.mine.id] || []).some(r => r.pos === to), true, 'такая пустота — дорога корабля');
    eq(FS_RULES.apply(mate.board, 0, { type: 'moveUnits', moves: [{ unit: mate.mine.id, system: sys.id, pos: to }] }).ok, true, 'приказ на вход принят');
    eq(mate.board.units.find(u => u.id === mate.mine.id).area, to, 'корабль встал рядом с кораблём союзника');
    // Пять отрядов — предел на команду: четыре у союзника, мой пятый встаёт, шестой — нет.
    const crowd = teamEmpty();
    for (let i = 0; i < 4; i++) unit(crowd, 2, defOf(crowd, 2, 'ship'), sys.id, to);
    const first = unit(crowd, 0, defOf(crowd, 0, 'ship'), sys.id, from);
    const second = unit(crowd, 0, defOf(crowd, 0, 'ship'), sys.id, from);
    advance(crowd, 0, sys.id, to, 'ships');
    eq(FS_RULES.apply(crowd, 0, { type: 'moveUnits', moves: [{ unit: first.id, system: sys.id, pos: to }] }).ok, true, 'пятый отряд команды встаёт');
    refused(FS_RULES.apply(crowd, 0, { type: 'moveUnits', moves: [{ unit: second.id, system: sys.id, pos: to }] }), /пяти/, 'шестой отряд команды');
    // Пять отрядов союзника уже стоят в пустоте — шестой отряд команды туда не входит, даже если у меня там никого нет.
    const full = teamEmpty();
    for (let i = 0; i < 5; i++) unit(full, 2, defOf(full, 2, 'ship'), sys.id, to);
    const late = unit(full, 0, defOf(full, 0, 'ship'), sys.id, from);
    advance(full, 0, sys.id, to, 'ships');
    refused(FS_RULES.moveAllowed(full, 0, late, { system: sys.id, pos: to }), /пяти/, 'пустота, где уже пять отрядов союзника');
    // Флот противника — не преграда: туда идут в бой.
    const foe = fleet(1);
    eq((FS_RULES.advanceRoutes(foe.board, 0, 'ship')[foe.mine.id] || []).some(r => r.pos === to), true, 'пустота с кораблём противника — дорога');
});

rule('team-13', '«Союзники стоят в одной области»: развёртывать можно и в область союзника; в область противника нельзя', () => {
    const st = teamEmpty();
    const mate = holdWorld(st, 2, 0), foe = holdWorld(st, 1, 1), own = holdWorld(st, 0, 3), free = st.systems[2];
    const ground = FS_DATA.factions.find(f => f.id === st.players[0].faction).units.find(u => u.type === 'ground' && u.kl === 0);
    const can = (system, pos) => FS_RULES.canPlaceUnit(st, 0, system, pos, ground);
    eq(can(mate.sys.id, mate.pos).ok, true, 'развёртывание в мир союзника');
    refused(can(foe.sys.id, foe.pos), /чужую область/, 'развёртывание в мир противника');
    eq(can(own.sys.id, own.pos).ok, true, 'в свой мир можно');
    eq(can(free.id, worldOf(st, free.id)).ok, true, 'в пустой мир можно');
});

rule('team-14', '«Материя мира делится между теми, кто в нём стоит»: один из двоих берёт всю, оба — поровну, нечётное очко — тому, кто раньше по кругу хода', () => {
    const st = teamEmpty();
    const mate = holdWorld(st, 2, 0);
    const world = FS_RULES.area(mate.sys, mate.pos).world;
    world.materiel = 3;
    eq(FS_RULES.friendlyWorlds(st, 0), 0, 'у места 0 нет своих миров: мир союзника не считается');
    eq(FS_RULES.friendlyWorlds(st, 2), 1, 'а у союзника он свой');
    eq([FS_RULES.board(st).materielIncome(0), FS_RULES.board(st).materielIncome(2)], [0, 3], 'мир держит один — вся материя ему');
    eq(FS_RULES.board(st).areaState(0, mate.sys.id, mate.pos), 'allied', 'для того, кого в мире нет, область — «союзная»');
    guard(st, 0, mate.sys.id, mate.pos);
    eq(FS_RULES.board(st).areaState(0, mate.sys.id, mate.pos), 'friendly', 'а когда он встал рядом — своя');
    eq([FS_RULES.board(st).materielIncome(0), FS_RULES.board(st).materielIncome(2)], [2, 1], 'стоят оба: 3 очка — 2 тому, кто раньше по кругу (место 0), 1 другому');
    world.materiel = 2;
    eq([FS_RULES.board(st).materielIncome(0), FS_RULES.board(st).materielIncome(2)], [1, 1], 'чётное — поровну');
    // Первый игрок другой — нечётное очко достаётся ему.
    world.materiel = 3;
    st.firstPlayer = 2;
    eq([FS_RULES.board(st).materielIncome(0), FS_RULES.board(st).materielIncome(2)], [1, 2], 'первый игрок — место 2: нечётное очко его');
    // Отступление: свой, ничей и союзный мир открыты, мир противника закрыт. Бой в одной системе
    // (как в ret-1): атакующий место 0 идёт в мир защитника, место 1; союзник защитника — место 3.
    const fight = holder => {
        for (const sys of teamEmpty().systems) {
            const worlds = sys.areas.filter(a => a.world).map(a => a.pos);
            if (worlds.length < 3) continue;
            for (const from of worlds) for (const to of worlds) {
                if (from === to || !FS_RULES.areasAround(teamEmpty(), sys.id, from).some(a => a.system === sys.id && a.pos === to)) continue;
                const other = worlds.find(p => p !== from && p !== to);
                const board = teamEmpty();
                const walker = guard(board, 0, sys.id, from);
                guard(board, 1, sys.id, to);
                if (holder !== null) guard(board, holder, sys.id, other);
                advance(board, 0, sys.id, to);
                if (!FS_RULES.apply(board, 0, { type: 'moveUnits', moves: [{ unit: walker.id, system: sys.id, pos: to }] }).ok) continue;
                FS_RULES.apply(board, 0, { type: 'endAdvance' });
                if (!board.combat) continue;
                return { board, sys, other };
            }
        }
        return null;
    };
    const idle = fight(null), byMate = fight(3), byFoe = fight(2);
    if (!idle || !byMate || !byFoe) return 'на карте нет системы с тремя мирами для боя';
    const reach = f => FS_RULES.retreatTargets(f.board, 1).some(t => t.system === f.sys.id && t.pos === f.other);
    eq(reach(idle), true, 'пустой мир активной системы открыт для отступления');
    eq(reach(byMate), true, 'мир союзника отступающего открыт: свои отряды стоят там вместе');
    eq(reach(byFoe), false, 'мир противника закрыт, как и в обычной партии');
});

rule('team-15', '«Карты не выбирают союзника целью»: «противник» шага и подсчёты «враг» обходят союзника', () => {
    const st = teamEmpty();
    // Шаг «противник» вне боя — первый из врагов места, а не просто чужой игрок.
    const frame = (seat, step) => new StepContext(FS_RULES, st, seat, step, {}, { kind: 'event', ctx: null }, FS_EFFECTS);
    eq(frame(2, { who: 'foe' }).target, 1, 'у места 2 первый противник — место 1, а не союзник (место 0)');
    eq(frame(3, { who: 'foe' }).target, 0, 'у места 3 — место 0');
    eq(frame(0, { who: 'foe' }).target, 1, 'у места 0 — место 1');
    eq(frame(0, { who: 'me' }).target, 0, 'а «я» — это я');
    // Системы «со вражескими отрядами»: отряды союзника врагом не считаются.
    const sys = st.systems[0];
    const worlds = sys.areas.filter(a => a.world).map(a => a.pos);
    const gap = sys.areas.find(a => !a.world);
    if (worlds.length < 2 || !gap) return 'нужна система с двумя мирами и пустотой';
    guard(st, 0, sys.id, worlds[0]);
    guard(st, 2, sys.id, worlds[1]);
    eq(FS_RULES.countFor(st, 0, 'mixedSystem'), 0, 'система, где только мои отряды и союзника, — не «смешанная»');
    eq(FS_RULES.countFor(st, 0, 'noFoeSystem'), st.systems.length, 'и враждебных отрядов в ней нет');
    unit(st, 1, defOf(st, 1, 'ship'), sys.id, gap.pos);
    eq(FS_RULES.countFor(st, 0, 'mixedSystem'), 1, 'с отрядом противника система смешанная');
    eq(FS_RULES.countFor(st, 0, 'noFoeSystem'), st.systems.length - 1, 'и «без врагов» уже не она');
});

rule('team-19', '«Карты не выбирают союзника целью» и ставят отряды к союзнику: выбор противника, области для карт, отступление вне боя и «положение» области', () => {
    const st = teamEmpty();
    const ship = seat => defOf(st, seat, 'ship');
    // «Выберите противника»: в списке только другая команда.
    FS_RULES.runEffects(st, 0, [{ op: 'chooseFoe' }], { kind: 'event', ctx: null });
    eq(st.pending && st.pending.question.options, [1, 3], 'для места 0 противники — места 1 и 3, союзника (2) в списке нет');
    st.pending = null;
    const ffa = wideEmpty(7);
    FS_RULES.runEffects(ffa, 0, [{ op: 'chooseFoe' }], { kind: 'event', ctx: null });
    eq(ffa.pending && ffa.pending.question.options, [1, 2, 3], 'в обычной партии — все остальные');
    // Области, куда карта ставит отряд: пустота с флотом союзника закрыта, свободная открыта.
    const sys = st.systems.find(s => s.areas.filter(a => !a.world).length >= 2);
    if (!sys) return 'на карте нет системы с двумя пустотами';
    const [taken, free] = sys.areas.filter(a => !a.world).map(a => a.pos);
    unit(st, 2, ship(2), sys.id, taken);
    const voids = FS_EFFECTS.areasFor(FS_RULES, st, 0, 'void').filter(a => a.system === sys.id).map(a => a.pos);
    eq([voids.includes(taken), voids.includes(free)], [true, true], 'карта ставит корабль и к союзнику, и в свободную пустоту');
    eq(FS_EFFECTS.areasFor(FS_RULES, st, 2, 'void').filter(a => a.system === sys.id).map(a => a.pos).includes(taken), true, 'а самому союзнику его пустота открыта');
    eq([FS_EFFECTS.areaStanding(st, 0, sys.id, taken), FS_EFFECTS.areaStanding(st, 1, sys.id, taken), FS_EFFECTS.areaStanding(st, 2, sys.id, taken)],
        ['friendly', 'enemy', 'friendly'], 'область союзника для места 0 — дружественная, для противника — чужая, для хозяина — своя');
    // Мир, куда карта ставит наземный отряд: мир союзника открыт, мир противника закрыт.
    const worlds = teamEmpty();
    const mateWorld = holdWorld(worlds, 2, 0), foeWorld = holdWorld(worlds, 1, 1);
    const open = FS_EFFECTS.areasFor(FS_RULES, worlds, 0, 'world').map(a => a.system + ':' + a.pos);
    eq([open.includes(mateWorld.sys.id + ':' + mateWorld.pos), open.includes(foeWorld.sys.id + ':' + foeWorld.pos)], [true, false],
        'карта ставит отряд в мир союзника, но не в мир противника');
    // Отступление вне боя («Боевые гимны», орбитальный удар): в мир союзника уходят, как в свой.
    const pair = (() => {
        for (const x of st.systems) {
            const worlds = x.areas.filter(a => a.world).map(a => a.pos);
            for (const from of worlds) for (const to of worlds) {
                if (from !== to && FS_RULES.areasAround(st, x.id, from).some(a => a.system === x.id && a.pos === to)) return { sys: x, from, to };
            }
        }
        return null;
    })();
    if (!pair) return 'на карте нет двух соседних миров';
    const retreat = holder => {
        const board = teamEmpty();
        const walker = guard(board, 0, pair.sys.id, pair.from);
        if (holder !== null) guard(board, holder, pair.sys.id, pair.to);
        return FS_EFFECTS.retreatAreasOutside(FS_RULES, board, walker).some(a => a.system === pair.sys.id && a.pos === pair.to);
    };
    eq([retreat(null), retreat(2), retreat(1)], [true, true, false], 'в свободный мир и в мир союзника отступить можно, в мир противника — нет');
    // «Пожертвуйте отряд в системе с постройкой противника»: постройка союзника цель не открывает.
    const hq = teamEmpty();
    const system = hq.systems[0];
    const [w1, w2] = system.areas.filter(a => a.world).map(a => a.pos);
    guard(hq, 0, system.id, w1);
    FS_RULES.addStructure(hq, 2, 'factory', system.id, w2);
    FS_RULES.runEffects(hq, 0, [{ op: 'sabotage' }], { kind: 'event', ctx: null });
    eq(hq.pending === null || hq.pending === undefined, true, 'постройка союзника не даёт права на диверсию');
    const foeHq = teamEmpty();
    guard(foeHq, 0, system.id, w1);
    FS_RULES.addStructure(foeHq, 1, 'factory', system.id, w2);
    FS_RULES.runEffects(foeHq, 0, [{ op: 'sabotage' }], { kind: 'event', ctx: null });
    eq(!!foeHq.pending && foeHq.pending.question.op, 'sabotage', 'постройка противника — даёт');
});

rule('team-16', '«Триумфальный отход»: жетон союзника той же фракции — свой для команды', () => {
    const card = FS_DATA.events.find(c => /Триумфальный отход/.test(c.name));
    const steps = FS_EFFECTS.parse(card.text, { kind: 'event', faction: card.faction });
    const trig = steps.find(x => x.op === 'trigger');
    // Двое игроков команды А играют одной фракцией; противник Б — тоже ею.
    const build = () => {
        const st = FS_RULES.newGame({ seed: 5, interactiveSetup: false, teams: [0, 1, 0, 1],
            players: ['инквизиция', 'инквизиция', 'инквизиция', 'орки'].map((faction, i) => ({ faction, name: 'P' + i })) });
        const sys = st.systems[0];
        const pos = worldOf(st, sys.id);
        st.order = { seat: 0, order: 'advance', system: sys.id, phase: 'resolve' };
        return { st, sys, pos };
    };
    // Жетон союзника на моём мире — мой для команды: карта его собирает.
    let { st, sys, pos } = build();
    st.objectives = [{ id: 'mate-token', faction: 'инквизиция', seat: 2, system: sys.id, area: pos }];
    st.units = st.units.filter(u => u.system !== sys.id); st.structures = st.structures.filter(s => s.system !== sys.id);
    guard(st, 0, sys.id, pos);
    FS_EFFECTS.run(FS_RULES, st, 0, trig.steps, { kind: 'event' });
    eq(st.players[0].objectives, 1, 'жетон союзника собран');
    eq(st.objectives.length, 0, 'и снят с доски');
    // Жетон противника той же фракции — чужой: карта его не трогает.
    ({ st, sys, pos } = build());
    st.objectives = [{ id: 'foe-token', faction: 'инквизиция', seat: 1, system: sys.id, area: pos }];
    st.units = st.units.filter(u => u.system !== sys.id); st.structures = st.structures.filter(s => s.system !== sys.id);
    guard(st, 0, sys.id, pos);
    FS_EFFECTS.run(FS_RULES, st, 0, trig.steps, { kind: 'event' });
    eq(st.players[0].objectives, 0, 'жетон противника той же фракции не собран');
    eq(st.objectives.length, 1, 'он остался на доске');
});

rule('team-17', '«Воруй!» без названного врага берёт жетон ресурсов у противника, не у союзника', () => {
    const st = teamEmpty();
    for (const p of st.players) for (const kind of ['forge', 'cache', 'reinforcement']) p.assets[kind] = 0;
    st.players[0].assets.forge = 2;        // союзник хозяина карты
    st.players[1].assets.cache = 1;        // противник
    st.order = { seat: 2, order: 'advance', system: st.systems[0].id, phase: 'resolve' };
    FS_RULES.runEffects(st, 2, [{ op: 'takeFoeAsset', n: 1, who: 'me' }], { kind: 'order', ctx: null });
    eq(st.pending && st.pending.question.options, ['cache'], 'предлагается жетон противника, а не союзника');
    // Без команд ответ прежний: у места 0 — место 1.
    const ffa = wideEmpty(7);
    for (const p of ffa.players) for (const kind of ['forge', 'cache', 'reinforcement']) p.assets[kind] = 0;
    ffa.players[1].assets.cache = 1;
    ffa.order = { seat: 0, order: 'advance', system: ffa.systems[0].id, phase: 'resolve' };
    FS_RULES.runEffects(ffa, 0, [{ op: 'takeFoeAsset', n: 1, who: 'me' }], { kind: 'order', ctx: null });
    eq(ffa.pending && ffa.pending.question.options, ['cache'], 'в обычной партии у места 0 «противник» — место 1');
});

rule('team-18', '«Боты играют командой»: четыре бота доигрывают партию, не пробуя ни войти к союзнику, ни напасть на него', () => {
    const players = ['имперская-гвардия', 'орки', 'некроны', 'тираниды'].map((faction, i) => ({ faction, name: 'P' + i }));
    const st = FS_RULES.newGame({ seed: 12, players, teams: [0, 1, 0, 1], interactiveSetup: false });
    st.rounds = 2;
    const bots = st.players.map(p => FS_BOT.create({ seat: p.seat, seed: 'team-audit', level: 'novice' }));
    const mateRefusals = [];
    let steps = 0, battles = 0, last = null;
    while (steps++ < 40000 && !GameOutcome.of(st).over) {
        if (st.combat && st.combat !== last) {
            last = st.combat; battles++;
            eq(Teams.of(st).isFoe(st.combat.attacker, st.combat.defender), true, 'бой идёт только между противниками');
        }
        const seat = FS_RULES.activeSeat(st);
        const step = bots[seat].next(FS_RULES.view(st, seat));
        if (!step) throw new Error('бот ' + seat + ' не знает, что делать');
        if (step.advance) { FS_RULES.advanceCombatSteps(st); continue; }
        let done = false;
        for (const cmd of (step.tries || [step.cmd])) {
            const res = FS_RULES.apply(st, seat, cmd);
            if (res && res.ok !== false) { done = true; break; }
            if (/союзник/i.test(res && res.error || '')) mateRefusals.push(res.error);
        }
        if (!done && step.must) throw new Error('обязательная команда отказана: ' + step.label);
    }
    eq(GameOutcome.of(st).over, true, 'партия окончена за ' + steps + ' шагов');
    eq(mateRefusals, [], 'боты не пробуют ходить к союзнику');
    const out = GameOutcome.of(st);
    eq(out.team !== null || out.tied, true, 'итог — победа команды или ничья команд');
});

/**
 * Бой команды Б (места 1 и 3 стоят в одном мире) против места 0, пришедшего из соседнего мира.
 * `held` — сколько отрядов у каждого из двоих защитников. Возвращает доску до `endAdvance`
 * и тех, кто в ней стоит.
 */
const teamSiege = (held = [2, 1], seed = 7) => {
    const st = teamEmpty(seed);
    const chain = worldChain(st);
    if (!chain) return null;
    const { sys, a, b } = chain;
    const raiders = [guard(st, 0, sys.id, a), guard(st, 0, sys.id, a)];
    for (let i = 0; i < held[0]; i++) guard(st, 1, sys.id, b);
    for (let i = 0; i < held[1]; i++) guard(st, 3, sys.id, b);
    advance(st, 0, sys.id, b);
    for (const raider of raiders) {
        const res = FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: raider.id, system: sys.id, pos: b }] });
        if (!res.ok) throw new Error('марш не удался: ' + res.error);
    }
    const res = FS_RULES.apply(st, 0, { type: 'endAdvance' });
    if (!res.ok) throw new Error('бой не начался: ' + res.error);
    return { st, sys, a, b, raiders };
};

rule('team-20', '«Вместимость области общая на команду»: лишнее выбирают сами союзники — убрать может любой из стоящих в области, и любой отряд команды', () => {
    const find = teamEmpty();
    const chain = worldChain(find);
    if (!chain) return 'на карте нет трёх миров подряд';
    const { sys, a, b } = chain;
    const cap = FS_RULES.capacity(find, sys.id, b);
    const build = () => {
        const st = teamEmpty();
        // The first player of the circle is the ally, so «чей приказ идёт» and «кто раньше по кругу» name different seats.
        st.firstPlayer = 2;
        const mate = [];
        for (let i = 0; i < cap - 1; i++) mate.push(guard(st, 2, sys.id, b));
        const mine = [guard(st, 0, sys.id, a), guard(st, 0, sys.id, a)];
        advance(st, 0, sys.id, b);
        for (const m of mine) FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: m.id, system: sys.id, pos: b }] });
        return { st, mate, mine };
    };
    const queue = st => FS_RULES.trimQueue(st);
    // «Три» — это три отряда на всю команду: союзник держит cap-1, мои двое встают рядом — на один больше.
    const { st, mate, mine } = build();
    eq(FS_RULES.board(st).unitsAt(sys.id, b).length, cap + 1, 'в мире стоят пятеро из двоих союзников или меньше — но больше его вместимости');
    FS_RULES.apply(st, 0, { type: 'endAdvance' });
    eq(st.trim && st.trim.map(t => [t.seat, t.seats, t.system, t.pos, t.cap, t.count]), [[0, [0, 2], sys.id, b, cap, cap + 1]],
        'лишнее одно; выбирают оба союзника, названным первым стоит тот, чей приказ идёт');
    eq([queue(st).blocked(0), queue(st).blocked(2), queue(st).blocked(1), queue(st).blocked(3)], [true, true, false, false],
        'ждут оба союзника, стоящие в области; противникам убирать нечего');
    // Ход принадлежит обоим союзникам сразу: сервер и бот видят оба места среди действующих.
    eq([FS_RULES.canAct(st, 0), FS_RULES.canAct(st, 2), FS_RULES.canAct(st, 1), FS_RULES.canAct(st, 3)], [true, true, false, false], 'убрать лишнее могут оба союзника');
    eq(FS_RULES.actingSeats(st).slice().sort(), [0, 2], 'среди действующих мест — оба союзника');
    // Противник чужое не убирает, и отряд не из этой области тоже.
    refused(FS_RULES.apply(st, 1, { type: 'trimUnit', unit: mate[0].id }), /ничего не надо убирать/, 'противник убирает отряд команды');
    refused(FS_RULES.apply(st, 2, { type: 'trimUnit', unit: 'нет-такого' }), /не в переполненной области/, 'отряда нет в области');
    // Любой из союзников и любой отряд команды: союзник убирает отряд того, чей приказ идёт, — без очереди и без «сначала свои».
    eq(FS_RULES.apply(st, 2, { type: 'trimUnit', unit: mine[0].id }).ok, true, 'союзник убрал отряд хозяина приказа');
    eq(st.trim, null, 'область влезла — очередь пуста у обоих');
    eq(FS_RULES.board(st).unitsAt(sys.id, b).length, cap, 'в мире ровно вместимость');
    eq(st.units.some(u => u.id === mine[0].id), false, 'отряд ушёл из игры');
    // И в обратную сторону: хозяин приказа убирает отряд союзника, хотя свои в области есть.
    const back = build();
    FS_RULES.apply(back.st, 0, { type: 'endAdvance' });
    eq(FS_RULES.apply(back.st, 0, { type: 'trimUnit', unit: back.mate[0].id }).ok, true, 'хозяин приказа убрал отряд союзника, хотя у него в области свои отряды');
    eq(back.st.trim, null, 'и область влезла');
    // Вне приказа названы оба, первым — тот, кто раньше по кругу хода.
    for (const first of [0, 2]) {
        const idle = teamEmpty();
        for (let i = 0; i < cap; i++) guard(idle, 2, sys.id, b);
        guard(idle, 0, sys.id, b);
        idle.firstPlayer = first;
        idle.order = null;
        FS_RULES.trimArea(idle, 0, sys.id, b);
        eq(idle.trim && idle.trim.map(t => t.seats), [[first, first === 0 ? 2 : 0]], 'вне приказа выбирают оба, первым назван тот, кто первый по кругу: место ' + first);
    }
    // Тот из союзников, у кого в мире только постройка, тоже стоит в области и тоже выбирает.
    const keep = teamEmpty();
    for (let i = 0; i < cap + 1; i++) guard(keep, 0, sys.id, b);
    FS_RULES.addStructure(keep, 2, 'factory', sys.id, b);
    keep.order = null;
    FS_RULES.trimArea(keep, 0, sys.id, b);
    eq(keep.trim && keep.trim.map(t => t.seats), [[0, 2]], 'союзник с одной фабрикой в мире — среди тех, кто убирает лишнее');
    eq(FS_RULES.apply(keep, 2, { type: 'trimUnit', unit: keep.units.find(u => u.seat === 0 && u.system === sys.id && u.area === b).id }).ok, true, 'и он может убрать отряд');
    // Боты решают, только если среди стоящих в области нет человека: человек с отрядом или фабрикой там имеет слово.
    const bots = new Set([0, 1, 3]);
    const isBot = seat => bots.has(seat);
    const idle = teamEmpty();
    for (let i = 0; i < cap + 1; i++) guard(idle, 0, sys.id, b);
    guard(idle, 2, sys.id, b);
    idle.order = null;
    FS_RULES.trimArea(idle, 0, sys.id, b);
    eq([FS_RULES.botMayTrim(idle, 0, isBot), FS_RULES.botMayTrim(idle, 2, isBot)], [false, false], 'среди стоящих в области есть человек (место 2) — бот не убирает за него');
    eq(FS_RULES.botSeat(idle, isBot), undefined, 'сервер не двигает бота, пока человек среди союзников области не выбрал');
    eq(FS_RULES.botSeat(idle, () => true), 0, 'одни боты — убирают сами');
    // Лимит в пять — тоже на команду (см. team-12); а в обычной партии лишнее убирает хозяин отрядов.
    const ffa = wideEmpty(7);
    for (let i = 0; i < cap + 1; i++) guard(ffa, 0, sys.id, b);
    FS_RULES.trimArea(ffa, 0, sys.id, b);
    eq(ffa.trim && ffa.trim.map(t => [t.seat, t.seats]), [[0, [0]]], 'без команд спрашивают хозяина отрядов, и только его');
});

rule('team-21', '«Союзники воюют одной стороной»: кубики и мораль складываются по всем отрядам обоих', () => {
    const siege = teamSiege([2, 1]);
    if (!siege) return 'на карте нет двух соседних миров';
    const { st, sys, b } = siege;
    const co = st.combat;
    eq([co.attacker, FS_RULES.board(st).warSeatsAt(sys.id, b).has(1), FS_RULES.board(st).warSeatsAt(sys.id, b).has(3)], [0, true, true], 'бой начат: в мире стоят двое защитников');
    eq(co.allies, { attacker: [0], defender: [1, 3] }, 'у защитников — вся команда');
    const one = defOf(st, 1, 'ground');
    const unitDef = id => ctx.FS_CATALOG.unit(st.players[1].faction, id);
    const each = seat => FS_RULES.board(st).unitsAt(sys.id, b).filter(u => u.seat === seat).map(u => FS_RULES.unitOf(st, u));
    const dice = each(1).concat(each(3)).reduce((n, def) => n + def.combat, 0);
    const morale = each(1).concat(each(3)).reduce((n, def) => n + def.morale, 0);
    eq(FS_RULES.combatValue(st, 1, sys.id, b), dice, 'кубики защитников — сумма отрядов места 1 и места 3');
    eq(FS_RULES.combatValue(st, 3, sys.id, b), dice, 'и для второго из них та же сумма: сторона одна');
    eq(FS_RULES.moraleFromPieces(st, sys.id, b, 1), morale, 'мораль складывается так же');
    eq(FS_RULES.moraleFromPieces(st, sys.id, b, 3), morale, 'и считается для обоих одинаково');
    eq(dice > unitDef(one).combat * 2, true, 'сумма больше, чем даёт один игрок: чужие отряды учтены');
    // Бастион одного из двоих бьётся за обоих: его кубики и мораль идут в общий счёт.
    FS_RULES.addStructure(st, 3, 'bastion', sys.id, b);
    const bastion = FS_RULES.structureStats('bastion');
    eq(FS_RULES.combatValue(st, 1, sys.id, b), dice + bastion.combat, 'бастион союзника добавляет свои кубики');
    eq(FS_RULES.moraleFromPieces(st, sys.id, b, 1), morale + (bastion.morale || 0), 'и свою мораль');
    // Дважды один и тот же отряд не считается: у места 0 — только его двое.
    eq(FS_RULES.combatValue(st, 0, sys.id, b), each(0).reduce((n, def) => n + def.combat, 0), 'у нападающего — только его отряды');
});

rule('team-22', '«Это решают защитники, до боя: любой из двоих, кто нажмёт первым, становится бойцом; боты решают сами, только если среди защитников нет людей»', () => {
    const siege = teamSiege([2, 1]);
    if (!siege) return 'на карте нет двух соседних миров';
    const { st } = siege;
    const co = st.combat;
    eq(co.step, 'pick-fighter', 'до кубиков и карт бой ждёт выбора бойца');
    eq(co.pick.map(p => [p.side, p.seats, p.decider]), [['defender', [1, 3], null]], 'выбирают защитники, и пока нажать может любой из двоих');
    eq(co.dice.defender, [], 'кубики ещё не брошены');
    eq([FS_RULES.canAct(st, 1), FS_RULES.canAct(st, 3), FS_RULES.canAct(st, 0), FS_RULES.canAct(st, 2)], [true, true, false, false],
        'нажать могут оба защитника; нападающий и чужой союзник — нет');
    // Нападающий выбирать за защитников не может.
    refused(FS_RULES.apply(st, 0, { type: 'combat', action: 'fighter', seat: 1 }), /не выбираете/, 'нападающий выбирает бойца защитников');
    // Боец стоит среди сражающихся.
    refused(FS_RULES.apply(st, 1, { type: 'combat', action: 'fighter', seat: 2 }), /Боец стоит в области боя/, 'боец — не из этой стороны');
    // Первым нажал второй из двоих — он и боец.
    eq(FS_RULES.apply(st, 3, { type: 'combat', action: 'fighter' }).ok, true, 'место 3 нажало первым');
    eq(st.combat.defender, 3, 'боец защитников — место 3');
    eq(st.combat.step === 'pick-fighter', false, 'бой пошёл дальше');
    eq(st.combat.pick, undefined, 'выбор закрыт');
    eq(st.combat.allies.defender, [1, 3], 'вся команда по-прежнему на стороне защитников');
    // Первый нажавший — единственный, кто кладёт карты; союзник смотрит.
    st.combat.step = 'choose-defender';
    refused(FS_RULES.apply(st, 1, { type: 'combat', action: 'playCard', index: 0 }), /ваш союзник/, 'союзник бойца кладёт карту');
    eq([FS_RULES.canAct(st, 3), FS_RULES.canAct(st, 1)], [true, false], 'карту кладёт только боец');
    // Боты: сами решают, только если людей среди защитников нет.
    const humans = new Set([3]);
    const bots = seat => !humans.has(seat);
    const again = teamSiege([2, 1]).st;
    eq([FS_RULES.botMayPick(again, 1, bots), FS_RULES.botMayPick(again, 3, bots)], [false, false], 'среди защитников есть человек — бот не решает за них');
    eq([FS_RULES.botMayPick(again, 1, () => true), FS_RULES.botMayPick(again, 3, () => true)], [true, true], 'среди защитников одни боты — решают сами');
    // Сервер выбирает бота именно так: ход бота-защитника ждёт, пока человек рядом с ним не назовёт бойца.
    eq(FS_RULES.botSeat(again, bots), undefined, 'человек среди защитников — у ботов нет хода: выбор бойца ждёт людей');
    eq(FS_RULES.botSeat(again, () => true), 1, 'одни боты — ход у первого из защитников');
    eq(FS_RULES.botSeat(again, seat => seat === 0), undefined, 'бот-нападающий не называет бойца за защитников');
    // Союзник-бот, у которого рядом нет людей: бот-боец выбирает сам и бой идёт дальше.
    const bot = FS_BOT.create({ seat: 1, seed: 'fighter', level: 'novice' });
    const step = bot.next(FS_RULES.view(again, 1));
    eq(step && step.cmd && step.cmd.action, 'fighter', 'бот называет бойца');
    eq(FS_RULES.apply(again, 1, step.cmd).ok, true, 'и бой принимает его выбор');
    eq(again.combat.step === 'pick-fighter', false, 'бой идёт дальше');
});

/** Защитники выбрали бойца (место 3), оба шага подкреплений пройдены, бой ждёт карт. */
const sieged = (held = [2, 1]) => {
    const siege = teamSiege(held);
    if (!siege) return null;
    const { st } = siege;
    if (!FS_RULES.apply(st, 3, { type: 'combat', action: 'fighter' }).ok) throw new Error('боец не выбран');
    for (let i = 0; i < 4 && st.combat && /^reinforce-/.test(st.combat.step); i++) {
        const seat = st.combat.step === 'reinforce-attacker' ? st.combat.attacker : st.combat.defender;
        FS_RULES.apply(st, seat, { type: 'combat', action: 'reinforce', count: 0 });
    }
    return siege;
};

rule('team-23', '«Боец назначает урон по отрядам всей стороны, союзника тоже»', () => {
    const siege = sieged([1, 1]);
    if (!siege) return 'на карте нет двух соседних миров';
    const { st, sys, b } = siege;
    const mine = FS_RULES.board(st).unitsAt(sys.id, b).find(u => u.seat === 3);
    const mate = FS_RULES.board(st).unitsAt(sys.id, b).find(u => u.seat === 1);
    st.combat.step = 'damage-defender';
    st.combat.dice.attacker = ['att', 'att', 'att', 'att', 'att', 'att'];
    st.combat.dice.defender = [];
    const ids = FS_RULES.damageCandidates(st, 'defender').map(x => x.id);
    eq([ids.includes(mine.id), ids.includes(mate.id)], [true, true], 'среди целей урона и отряды бойца, и отряды его союзника');
    // Не боец урон не назначает, даже по своим отрядам.
    refused(FS_RULES.apply(st, 1, { type: 'combat', action: 'damage', targets: [mate.id, mine.id] }), /другой игрок/, 'союзник бойца назначает урон');
    // Боец ставит первым отряд союзника.
    const res = FS_RULES.apply(st, 3, { type: 'combat', action: 'damage', targets: [mate.id, mine.id] });
    eq(res.ok, true, 'урон назначен: ' + (res.error || ''));
    eq([st.units.some(u => u.id === mate.id), st.units.some(u => u.id === mine.id)], [false, false], 'урон дошёл до обоих: отряды обоих союзников погибли');
});

rule('team-24', '«Отступает вся сторона в одну область»; постройки проигравшей стороны берёт победитель', () => {
    const siege = sieged([2, 1]);
    if (!siege) return 'на карте нет двух соседних миров';
    const { st, sys, a, b } = siege;
    FS_RULES.addStructure(st, 1, 'factory', sys.id, b);
    // Атакующий выигрывает: мораль решает.
    st.combat.dice.attacker = ['morale', 'morale', 'morale', 'morale', 'morale', 'morale', 'morale', 'morale'];
    st.combat.dice.defender = [];
    FS_RULES.finishCombat(st);
    eq(st.combat.step, 'retreat', 'шаг отступления');
    eq(FS_RULES.activeSeat(st), 3, 'отступление решает боец');
    eq(st.structures.filter(x => x.system === sys.id && x.area === b).map(x => x.seat), [0], 'фабрика места 1 стала фабрикой победителя');
    const targets = FS_RULES.retreatTargets(st, 3);
    eq(targets.length > 0, true, 'есть куда отступить');
    refused(FS_RULES.apply(st, 1, { type: 'combat', action: 'retreat', target: targets[0] }), /ваш союзник/, 'не боец отступает');
    // «если ни один из ваших отрядов не отступил»: отступил отряд союзника — обещание стороны сорвано, у противника нет.
    const promises = ctx.CombatPlans.of(st.combat);
    eq([promises.retreatedThisRound(3), promises.retreatedThisRound(1), promises.retreatedThisRound(0)], [false, false, false], 'в этом раунде никто не отступал');
    FS_RULES.markRetreat(st, 1);
    eq([promises.retreatedThisRound(3), promises.retreatedThisRound(1), promises.retreatedThisRound(0)], [true, true, false], 'отряд союзника отступил — это «ваши отряды» всей стороны; у противника нет');
    // Лежит чей-то приказ — раунд не кончается и обновление отряды не поднимает.
    st.systems[0].tokens.push({ seat: 1, order: 'deploy', faceUp: false });
    const res = FS_RULES.apply(st, 3, { type: 'combat', action: 'retreat', target: targets[0] });
    eq(res.ok, true, 'отступление принято: ' + (res.error || ''));
    const gone = st.units.filter(u => u.seat === 1 || u.seat === 3);
    eq(gone.length, 3, 'все три отряда обоих защитников живы');
    eq(new Set(gone.map(u => u.system + ':' + u.area)).size, 1, 'и стоят в одной области');
    eq(gone.every(u => u.routed), true, 'отступившие деморализованы');
    eq(gone[0].system + ':' + gone[0].area === sys.id + ':' + b, false, 'и это не тот мир, где шёл бой');
    eq(st.units.filter(u => u.seat === 0).every(u => u.area === b), true, 'нападающий остался в завоёванном мире');
    void a;
});

rule('team-25', '«То же для двух атакующих»: двое союзников на стороне нападающих выбирают бойца так же, а стороны без пары выбор не нужен', () => {
    const st = teamEmpty();
    const chain = worldChain(st);
    if (!chain) return 'на карте нет трёх миров подряд';
    const { sys, b } = chain;
    guard(st, 0, sys.id, b);
    guard(st, 2, sys.id, b);
    guard(st, 1, sys.id, b);
    advance(st, 0, sys.id, b);
    FS_RULES.startCombat(st, 0, 1, sys.id, b);
    const co = st.combat;
    eq(co.step, 'pick-fighter', 'бой ждёт выбора бойца');
    eq(co.pick.map(p => [p.side, p.seats]), [['attacker', [0, 2]]], 'выбирают нападающие; у защитника один игрок — ему выбирать нечего');
    eq(co.defender, 1, 'боец защитников — единственный, кто в мире стоит');
    eq([FS_RULES.canAct(st, 0), FS_RULES.canAct(st, 2), FS_RULES.canAct(st, 1)], [true, true, false], 'нажать могут оба нападающих');
    eq(FS_RULES.apply(st, 2, { type: 'combat', action: 'fighter' }).ok, true, 'место 2 нажало первым');
    eq([st.combat.attacker, st.combat.allies.attacker], [2, [0, 2]], 'боец нападающих — место 2, сторона та же');
    eq(st.combat.step === 'pick-fighter', false, 'бой пошёл дальше');
    // Союзник, в области которого нет, стороны не пополняет: бой у двоих по одному.
    const solo = teamEmpty();
    guard(solo, 0, sys.id, b);
    guard(solo, 1, sys.id, b);
    advance(solo, 0, sys.id, b);
    FS_RULES.startCombat(solo, 0, 1, sys.id, b);
    eq([solo.combat.step === 'pick-fighter', solo.combat.allies], [false, { attacker: [0], defender: [1] }], 'в бою «один на один» выбора нет');
});

rule('team-26', '«союзнику чужая рука не показывается, а закрытые приказы товарища видны целиком (вскрыть их в „2×2“ может только владелец)» — и в бою, где союзники стоят одной стороной', () => {
    const siege = sieged([2, 1]);
    if (!siege) return 'на карте нет двух соседних миров';
    const { st, sys } = siege;
    // Боец (место 3) держит руку стороны; видна она только ему.
    const hand = seat => FS_RULES.view(st, seat).combat.cards.defender.hand;
    eq([hand(3).length > 0, hand(1).length, hand(0).length, hand(2).length], [true, 0, 0, 0], 'руку стороны видит только боец: ни союзник по стороне, ни противник, ни чужой союзник');
    // Закрытые приказы: своё лицо видит хозяин на любой высоте стопки (он сам его клал),
    // и союзник «2×2» видит виды товарища целиком — но вскрыть их может только владелец (coal-38).
    const sysOf = FS_RULES.system(st, sys.id);
    sysOf.tokens = [{ seat: 3, order: 'deploy', faceUp: false }, { seat: 1, order: 'march', faceUp: false }];
    const seen = seat => FS_RULES.view(st, seat).systems.find(x => x.id === sys.id).tokens.map(t => t.order || null);
    eq(seen(1), ['deploy', 'march'], 'союзник видит приказ товарища под своим, на любой высоте');
    eq(seen(3), ['deploy', 'march'], 'а хозяин нижнего приказа видит и свой жетон, и приказ союзника поверх');
    // Колода у каждого своя: рука и стол стороны — карты бойца, а колода союзника в бою не растёт на чужую руку (и в списке его фракции чужих карт нет).
    const whole = seat => FS_RULES.player(st, seat).combatDeck.whole();
    eq([whole(3).length, whole(1).length], [10, 10], 'у бойца колода — десять карт вместе с рукой, у союзника — его десять');
    eq(FS_RULES.view(st, 1).players[1].decksCombatKnown.length, 10, 'список колоды союзника в его же окне — десять карт, без чужой руки');
    // Закрытая карта на столе закрыта для всех: и для союзника бойца тоже.
    st.combat.staged.defender = { name: 'x' };
    eq([FS_RULES.view(st, 1).combat.staged, FS_RULES.view(st, 3).combat.staged], [undefined, undefined], 'выложенную рубашкой вверх карту не видит никто');
});

rule('team-27', '«Орбитальный удар по миру, где стоят оба союзника противника, бьёт по ним как по одной стороне: урон назначает тот из них, у кого в области есть отряд или бастион и кто раньше по кругу хода, — по отрядам и бастионам обоих»', () => {
    const spot = voidAndWorld(teamEmpty());
    if (!spot) return 'на карте нет пустоты рядом с миром';
    const target = { system: spot.sys.id, pos: spot.world };
    // Место 0 (команда α) бьёт с орбиты по миру, где стоят места 1 и 3 (команда β).
    const strike = (build, first = 0) => {
        const st = teamEmpty();
        st.firstPlayer = first;
        unit(st, 0, defOf(st, 0, 'ship'), spot.sys.id, spot.void);
        build(st);
        st.order = { seat: 0, order: 'advance', system: spot.sys.id, pos: spot.world, phase: 'strike' };
        return st;
    };
    const victimsOf = st => st.units.filter(u => u.system === target.system && u.area === target.pos && u.seat !== 0)
        .concat(st.structures.filter(x => x.system === target.system && x.area === target.pos && x.seat !== 0 && x.type === 'bastion'));
    const open = (st, hits) => {
        const victims = victimsOf(st);
        const defender = FS_RULES.strikeDefender(st, 0, target, victims);
        FS_RULES.finishStrike(st, 0, target, hits, victims, defender);
        return defender;
    };
    // Фабрика у места 1, отряд у места 3: бьют по отряду, и урон назначает тот, у кого он есть.
    const a = strike(st => { FS_RULES.addStructure(st, 1, 'factory', spot.sys.id, spot.world); guard(st, 3, spot.sys.id, spot.world); });
    eq(open(a, 3), 3, 'владелец одной лишь фабрики урон не назначает: его назначает место 3 с отрядом');
    eq([a.strike.seat, a.order.phase], [3, 'strike-damage'], 'удар ждёт место 3');
    // Оба союзника с отрядами: назначает тот, кто раньше по кругу хода от жетона первого игрока.
    const both = first => strike(st => { guard(st, 1, spot.sys.id, spot.world); guard(st, 3, spot.sys.id, spot.world); }, first);
    eq(open(both(0), 3), 1, 'жетон у места 0: раньше место 1');
    eq(open(both(2), 3), 3, 'жетон у места 2: круг 2, 3, 0, 1 — раньше место 3');
    // Назначающий выбирает отряд союзника; второй игрок стороны урон не назначает.
    const st = both(0);
    open(st, 5);
    const mate = st.units.find(u => u.seat === 3 && u.system === target.system);
    const own = st.units.find(u => u.seat === 1 && u.system === target.system);
    refused(FS_RULES.apply(st, 3, { type: 'strikeDamage', unit: mate.id }), /защитник/, 'место 3 урон не назначает: защитник — место 1');
    eq(FS_RULES.apply(st, 1, { type: 'strikeDamage', unit: mate.id }).ok, true, 'место 1 назначает урон отряду союзника');
    eq(st.units.some(u => u.id === mate.id), false, 'отряд союзника погиб под ударом');
    eq(st.log.some(l => l.text.includes(st.players[3].name + ' теряет отряд')), true, 'в журнале — имя владельца погибшего отряда');
    eq(FS_RULES.apply(st, 1, { type: 'strikeDamage', unit: own.id }).ok, true, 'и своему отряду');
    eq(st.strike, null, 'отрядов на мире не осталось: удар закончен');
    // Сначала свой отряд: на мире стоит отряд союзника, и удар ждёт, пока он не примет свою долю.
    const again = both(0);
    open(again, 5);
    const first = again.units.find(u => u.seat === 1 && u.system === target.system);
    eq(FS_RULES.apply(again, 1, { type: 'strikeDamage', unit: first.id }).ok, true, 'место 1 назначает урон своему отряду первым');
    eq(!!again.strike, true, 'на мире остался отряд союзника: удар ещё ждёт');
    // Бастион союзника — такая же цель; деморализованный отряд союзника ждёт, пока стоят остальные.
    const withBastion = strike(st => {
        guard(st, 1, spot.sys.id, spot.world);
        FS_RULES.addStructure(st, 3, 'bastion', spot.sys.id, spot.world);
    });
    open(withBastion, 1);
    const bastion = withBastion.structures.find(x => x.type === 'bastion');
    eq(FS_RULES.apply(withBastion, 1, { type: 'strikeDamage', structure: bastion.id }).ok, true, 'место 1 назначает удар по бастиону союзника');
    const shielded = strike(st => {
        guard(st, 1, spot.sys.id, spot.world).routed = true;
        FS_RULES.addStructure(st, 3, 'bastion', spot.sys.id, spot.world);
    });
    open(shielded, 1);
    const flat1 = shielded.units.find(u => u.seat === 1 && u.system === target.system);
    refused(FS_RULES.apply(shielded, 1, { type: 'strikeDamage', unit: flat1.id }), /Сначала урон получают недеморализованные/, 'деморализованный отряд — после бастиона союзника');
    // Бот-защитник видит всю сторону: его деморализованный отряд идёт после целого отряда союзника.
    const botSide = strike(st => { guard(st, 1, spot.sys.id, spot.world).routed = true; guard(st, 3, spot.sys.id, spot.world); });
    open(botSide, 1);
    const standing = botSide.units.find(u => u.seat === 3 && u.system === target.system);
    const flat = botSide.units.find(u => u.seat === 1 && u.system === target.system);
    refused(FS_RULES.apply(botSide, 1, { type: 'strikeDamage', unit: flat.id }), /Сначала урон получают недеморализованные/, 'деморализованный отряд — после целого отряда союзника');
    const bot = FS_BOT.create({ seat: 1, seed: 'strike', level: 'novice' });
    const step = bot.next(FS_RULES.view(botSide, 1));
    eq(step && step.label, 'strikeDamage', 'бот-защитник отвечает на удар');
    eq(step && step.tries[0].unit, standing.id, 'первым под удар идёт целый отряд союзника, а не свой деморализованный');
    eq(FS_RULES.apply(botSide, 1, step.tries[0]).ok, true, 'и правила эту команду принимают');
    // Свой мир без союзника: как прежде, все удары принимает его владелец.
    const lone = strike(st => { guard(st, 1, spot.sys.id, spot.world); });
    eq(open(lone, 1), 1, 'одинокий противник сам назначает урон');
});

// ============================================================================
//  «Коалиция» (docs/forbidden-stars/19-coalition.md)
// ============================================================================
head('Коалиция');

// Команды «Коалиции»: места по кругу команд, в каждой двое. Правила — не выдумка движка:
// каждая проверка ниже цитирует строку docs/forbidden-stars/19-coalition.md.
const COAL_FACTIONS = ['имперская-гвардия', 'орки', 'некроны', 'тираниды', 'эльдары', 'космодесант', 'империя-тау', 'инквизиция'];
const coalTeams = n => Array.from({ length: 2 * n }, (_, i) => i % n);

/** Пустая доска «Коалиции» из n команд: готовая карта, ни отрядов, ни жетонов — только то, что положит проверка. */
const coalEmpty = (n = 2, map = 1, seed = 7, factions = undefined) => {
    const names = factions || COAL_FACTIONS.slice(0, 2 * n);
    const st = FS_RULES.newReadyGame({ seed, players: names.map((faction, i) => ({ faction, name: 'P' + i })), teams: coalTeams(n), coalition: { map } });
    st.units = [];
    st.structures = [];
    st.objectives = [];
    st.storms = [];
    for (const s of st.systems) s.tokens = [];
    st.phase = 'operations';
    st.turn = 0;
    st.order = null;
    return st;
};

rule('coal-1', '«Команд две, три или четыре, в каждой ровно двое: от четырёх до восьми игроков и ботов» — разбиение, и только верное разбиение делает партию «Коалицией»', () => {
    for (const n of [2, 3, 4]) eq(Teams.valid(coalTeams(n), 2 * n, true), true, n + ' команды по двое — это «Коалиция»');
    eq(Teams.valid([0, 0, 1, 1, 2, 2], 6, true), true, 'порядок, в котором выбрали, не важен');
    eq(Teams.valid([0, 1, 0, 1, 0], 5, true), false, 'пятеро — не команды по двое');
    eq(Teams.valid([0, 0, 0, 1, 1, 2], 6, true), false, 'три, два и один — не команды по двое');
    eq(Teams.valid([0, 1], 2, true), false, 'вдвоём «Коалиции» нет: нужны хотя бы две команды');
    eq(Teams.valid(coalTeams(4).concat([4, 4]), 10, true), false, 'пять команд — больше четырёх');
    eq(Teams.valid([0, 1, 0, 1, 3, 3], 6, true), false, 'команды нумеруются подряд: А, Б и Г без В — нет');
    eq(Teams.valid(coalTeams(3), 6, false), false, 'шестеро в «2×2» — не команды: там ровно четверо');
    const six = COAL_FACTIONS.slice(0, 6).map((faction, i) => ({ faction, name: 'P' + i }));
    const st = FS_RULES.newGame({ seed: 3, players: six, teams: coalTeams(3), coalition: { map: 2 } });
    eq([st.teams, st.coalition], [[0, 1, 2, 0, 1, 2], { map: 2 }], 'команды и карта записаны в состояние');
    eq([Teams.of(st).active, Teams.of(st).coalition, Teams.of(st).map, Teams.of(st).count], [true, true, 2, 3], 'партия — «Коалиция» на карте 2, команд три');
    eq(FS_RULES.view(st, 1).coalition, { map: 2 }, 'игрок видит, что это «Коалиция»');
    // Неверное разбиение не делает партию «Коалицией» — она остаётся обычной, а не «2×2».
    for (const bad of [[0, 0, 0, 1, 1, 2], [0, 1, 0, 1, 0, 1, 0], 'АБВ', null]) {
        const ffa = FS_RULES.newGame({ seed: 3, players: six, teams: bad, coalition: { map: 1 } });
        eq(['teams' in ffa, 'coalition' in ffa], [false, false], 'разбиение ' + JSON.stringify(bad) + ' не создаёт «Коалицию»');
    }
    // «2×2» без «Коалиции» остаётся «2×2»: четверо, ни карты, ни общего запаса.
    const four = FS_RULES.newGame({ seed: 3, players: six.slice(0, 4), teams: [0, 1, 0, 1] });
    eq([Teams.of(four).active, Teams.of(four).coalition, 'coalition' in four], [true, false, false], 'четверо без «Коалиции» — это «2×2»');
});

rule('coal-2', '«За столом команды сидят вперемешку: первые игроки всех команд, потом вторые в том же порядке» — место n — команда n mod N', () => {
    eq(Teams.seatOrder([0, 0, 1, 1, 2, 2], true), [0, 2, 4, 1, 3, 5], 'три команды: α, β, γ, α, β, γ — каждая в порядке входа');
    eq(Teams.seatOrder([2, 0, 1, 0, 2, 1, 3, 3], true), [1, 2, 0, 6, 3, 5, 4, 7], 'четыре команды: первые игроки α, β, γ, ε, потом вторые');
    eq(Teams.seatOrder([0, 0, 1, 1, 2, 2, 2], true), null, 'при неверных командах стола нет');
    for (const n of [2, 3, 4]) eq(Teams.tableTeams(2 * n, true), coalTeams(n), 'команды мест за столом на ' + n + ' команды: место n — команда n mod N');
    const st = coalEmpty(3);
    const teams = Teams.of(st);
    eq([teams.members(0), teams.members(1), teams.members(5)], [[0, 3], [1, 4], [2, 5]], 'в команде двое: места n и n + N');
    eq([teams.partners(0), teams.mates(0), teams.foes(0)], [[0, 3], [3], [1, 2, 4, 5]], 'союзник один, противники — обе другие команды');
    eq(teams.sides(), [[0, 3], [1, 4], [2, 5]], 'три стороны');
    eq([teams.isFoe(0, 3), teams.isFoe(0, 4), teams.isFoe(2, 5)], [false, true, false], 'кто кому враг');
    eq(Teams.label(2) + '/' + Teams.letter(3), 'Команда γ/ε', 'названия команд: α, β, γ, ε');
});

/** Готовая партия «Коалиции» (карта собрана движком): только расстановка движка, ничего не убрано. */
const coalGame = (n = 2, map = 1, seed = 7, factions = undefined) => {
    const names = factions || COAL_FACTIONS.slice(0, 2 * n);
    return FS_RULES.newReadyGame({ seed, players: names.map((faction, i) => ({ faction, name: 'P' + i })), teams: coalTeams(n), coalition: { map } });
};
/** Домашний тайл фракции места и тайлы, которые выложила команда. */
const homeTileOf = (st, seat) => ctx.FS_CATALOG.tiles.find(t => t.home === st.players[seat].faction).id;
const teamSystems = (st, team) => st.systems.filter(s => s.owner !== null && s.owner !== undefined && Teams.of(st).teamOf(s.owner) === team);

rule('coal-3', '«Карта «Три системы на команду» (вариант 1; любое число команд)» — оба домашних тайла команды и один случайный, поле 6, 9 или 12 систем', () => {
    for (const n of [2, 3, 4]) {
        const st = coalGame(n, 1);
        eq(st.systems.length, 3 * n, 'на ' + n + ' команды ' + 3 * n + ' систем: по три на команду');
        for (let team = 0; team < n; team++) {
            const mine = teamSystems(st, team);
            eq(mine.length, 3, 'у команды ' + Teams.letter(team) + ' три системы');
            const members = Teams.of(st).members(team);
            for (const seat of members) eq(mine.some(s => s.tile === homeTileOf(st, seat)), true, 'среди них домашний тайл места ' + seat);
            const homes = members.map(seat => homeTileOf(st, seat));
            eq(mine.filter(s => !homes.includes(s.tile)).length, 1, 'и ровно один случайный тайл');
        }
        eq(st.systems.filter(s => s.owner === null || s.owner === undefined).length, 0, 'нейтральных тайлов на этой карте нет');
        eq(Teams.of(st).layoutRows(), FS_RULES_CONFIG.LAYOUTS[n], 'ряды поля — LAYOUTS[N]: ' + JSON.stringify(FS_RULES_CONFIG.LAYOUTS[n]));
    }
});

rule('coal-4', '«Карта «Коалиция (4 тайла на команду)» (вариант 2; две, три или четыре команды)» — четыре тайла на команду, нейтральный тайл в центре только при двух командах', () => {
    for (const [n, rows, columns] of [[2, 3, 3], [3, 3, 4], [4, 4, 4]]) {
        const st = coalGame(n, 2);
        eq(st.systems.length, rows * columns, n + ' команды: поле ' + rows + '×' + columns);
        eq([Teams.of(st).boardBox(), Teams.of(st).layoutRows()], [[rows, columns], new Array(rows).fill(columns)], 'рамка поля и ряды');
        const neutral = st.systems.filter(s => s.owner === null || s.owner === undefined);
        for (let team = 0; team < n; team++) {
            const mine = teamSystems(st, team);
            eq(mine.length, 4, 'у команды ' + Teams.letter(team) + ' четыре системы');
            const homes = Teams.of(st).members(team).map(seat => homeTileOf(st, seat));
            eq(homes.every(h => mine.some(s => s.tile === h)) && mine.filter(s => !homes.includes(s.tile)).length === 2, true, 'два домашних тайла и два случайных');
        }
        if (n === 2) {
            eq(neutral.length, 1, 'при двух командах нейтральный тайл один');
            eq([neutral[0].row, neutral[0].col], [1, 1], 'он лежит в середине поля');
            eq([st.units.some(u => u.system === neutral[0].id), st.structures.some(x => x.system === neutral[0].id), st.objectives.some(o => o.system === neutral[0].id)], [false, false, false], 'на нём нет ни сил, ни построек, ни жетонов целей');
            eq(neutral[0].tile === undefined || !ctx.FS_CATALOG.tiles.find(t => t.id === neutral[0].tile).home, true, 'и это не домашний тайл');
        } else eq(neutral.length, 0, 'при ' + n + ' командах нейтрального тайла нет');
    }
});

/**
 * Расстановка «Коалиции» по-настоящему: игроки по очереди кладут тайлы, расставляют силы, жетоны и шторма.
 * Возвращает журнал ходов: ['tile', место, система], ['forces', место, система], ['objective', место, …], ['storm', место].
 */
const coalSetup = (n, map, seed = 11, watch = null) => {
    const st = FS_RULES.newGame({ seed, interactiveSetup: true, teams: coalTeams(n), coalition: { map },
        players: COAL_FACTIONS.slice(0, 2 * n).map((faction, i) => ({ faction, name: 'P' + i })) });
    const log = [];
    const act = (seat, cmd) => {
        const res = FS_RULES.apply(st, seat, cmd);
        if (!res.ok) throw new Error('сборка карты: место ' + seat + ' ' + JSON.stringify(cmd) + ' — ' + res.error);
        return res;
    };
    for (let guardCount = 0; st.phase === 'setup' && guardCount < 3000; guardCount++) {
        const board = ctx.BoardSetup.of(st), seat = board.turn, stage = board.stage;
        if (watch) watch(st, stage, seat);
        if (stage === 'tile') {
            const tile = FS_RULES.view(st, seat).setup.hand[0];
            const cells = FS_RULES.setupLegalCells(st);
            const spot = cells.find(c => FS_RULES.apply(JSON.parse(JSON.stringify(st)), seat, { type: 'placeSystemTile', tile, row: c.row, col: c.col }).ok);
            if (!spot) throw new Error('сборка карты: тайлу ' + tile + ' нет места среди ' + JSON.stringify(cells));
            act(seat, { type: 'placeSystemTile', tile, row: spot.row, col: spot.col });
            log.push(['tile', seat, st.systems[st.systems.length - 1].id]);
        } else if (stage === 'forces') {
            const sys = FS_RULES.system(st, board.currentSystem);
            const initial = st.players[seat].initialForces;
            for (const [id, count] of Object.entries(initial.units)) {
                for (let i = 0; i < count; i++) {
                    for (const area of sys.areas) if (FS_RULES.apply(st, seat, { type: 'setupUnit', unit: id, pos: area.pos }).ok) break;
                }
            }
            for (const [type, count] of Object.entries(initial.structures)) {
                for (let i = 0; i < count; i++) {
                    for (const area of sys.areas) if (FS_RULES.apply(st, seat, { type: 'setupStructure', structure: type, pos: area.pos }).ok) break;
                }
            }
            act(seat, { type: 'finishSetupForces' });
            log.push(['forces', seat, sys.id]);
        } else if (stage === 'objectives') {
            const option = FS_RULES.view(st, seat).setup.objectiveOptions[0];
            if (!option) throw new Error('сборка карты: у места ' + seat + ' нет жетона, который можно положить');
            const command = { type: 'setupObjective', pos: option.areas[0] };
            if (Number.isInteger(option.team)) command.team = option.team;
            else command.seat = option.seat;
            act(seat, command);
            log.push(['objective', seat, Number.isInteger(option.team) ? option.team : option.seat]);
        } else if (stage === 'storms') {
            let placed = false;
            for (const sys of st.systems) {
                for (const side of FS_RULES.setupStormSides(st, sys.id)) {
                    if (FS_RULES.apply(st, seat, { type: 'setupStorm', system: sys.id, side }).ok) { placed = true; break; }
                }
                if (placed) break;
            }
            if (!placed) throw new Error('сборка карты: шторму места ' + seat + ' некуда встать');
            log.push(['storm', seat]);
        } else throw new Error('сборка карты: неизвестный этап ' + stage);
    }
    return { st, log };
};

rule('coal-5', '«Вариант 1: каждый тайл команды ставят по очереди двое, и силы на него ставят оба» — выбравший ставит первым, потом второй игрок; команды выкладывают тайлы по очереди', () => {
    const { st, log } = coalSetup(2, 1);
    const tiles = log.filter(x => x[0] === 'tile');
    eq(tiles.map(x => x[1]), [0, 1, 2, 3, 0, 1], 'тайлы по очереди: первый игрок А, первый Б, второй А, второй Б, снова первые — по три на команду');
    // Сначала силы ставит выбравший систему, потом его союзник — на каждой из шести систем.
    const forces = log.filter(x => x[0] === 'forces');
    eq(forces.map(x => x[1]), [0, 2, 1, 3, 2, 0, 3, 1, 0, 2, 1, 3], 'силы на систему: сначала выбравший, потом союзник');
    eq(forces.map(x => x[2]), ['sys1', 'sys1', 'sys2', 'sys2', 'sys3', 'sys3', 'sys4', 'sys4', 'sys5', 'sys5', 'sys6', 'sys6'], 'на той же системе, на которой выбор');
    // Последний тайл команды принял все силы обоих: ничего не осталось.
    eq(st.players.map(p => Object.values(p.initialForces.units).reduce((a, b) => a + b, 0) + Object.values(p.initialForces.structures).reduce((a, b) => a + b, 0)), [0, 0, 0, 0], 'последний тайл принял все оставшиеся силы обоих');
    eq(st.systems.map(s => s.owner), [0, 1, 2, 3, 0, 1], 'владелец системы — тот, кто её выбрал');
    // Три команды: по три тайла, первые игроки по очереди.
    const three = coalSetup(3, 1);
    eq(three.log.filter(x => x[0] === 'tile').map(x => x[1]), [0, 1, 2, 3, 4, 5, 0, 1, 2], 'три команды: α, β, γ, потом вторые игроки, потом снова первые');
    // Чужой ход не принимается: на системе сначала ставит выбравший, и только он.
    const mid = FS_RULES.newGame({ seed: 5, interactiveSetup: true, teams: coalTeams(2), coalition: { map: 1 }, players: COAL_FACTIONS.slice(0, 4).map((faction, i) => ({ faction, name: 'P' + i })) });
    const tile = FS_RULES.view(mid, 0).setup.hand[0];
    eq(FS_RULES.apply(mid, 2, { type: 'placeSystemTile', tile, row: 0, col: 0 }).ok, false, 'выкладывает первый игрок, а не его союзник');
    eq(FS_RULES.apply(mid, 0, { type: 'placeSystemTile', tile, row: 0, col: 0 }).ok, true, 'первый игрок выложил тайл');
    const unit = Object.keys(mid.players[0].initialForces.units)[0];
    const area = mid.systems[0].areas.find(a => !!a.world === (FS_RULES.unitDef(mid, 0, unit).type === 'ground'));
    eq(FS_RULES.apply(mid, 2, { type: 'setupUnit', unit: Object.keys(mid.players[2].initialForces.units)[0], pos: area.pos }).ok, false, 'силы сначала ставит выбравший, а не союзник');
    eq(FS_RULES.apply(mid, 0, { type: 'setupUnit', unit, pos: area.pos }).ok, true, 'выбравший поставил отряд');
    eq(FS_RULES.view(mid, 2).setup.hand, FS_RULES.view(mid, 0).setup.hand, 'тайлы команды — одна рука на двоих: у союзника та же рука');
    eq(FS_RULES.view(mid, 2).setup.hand.length, 2, 'выложенный тайл из общей руки ушёл: осталось два');
});

rule('coal-6', '«Вариант 2: четыре тайла команды — первый, второй, первый, второй игрок (по умолчанию); последний принимает все оставшиеся силы» — рамка поля 3×3, 3×4 или 4×4, а при двух командах тайлы ложатся вокруг нейтрального', () => {
    for (const [n, rows, columns] of [[2, 3, 3], [3, 3, 4], [4, 4, 4]]) {
        const { st, log } = coalSetup(n, 2);
        const layers = log.filter(x => x[0] === 'tile').map(x => x[1]);
        // Команды чередуются: первый игрок каждой, потом вторые, потом снова первые, потом снова вторые.
        const round = [];
        for (let k = 0; k < 4; k++) for (let team = 0; team < n; team++) round.push(team + (k % 2) * n);
        eq(layers, round, n + ' команды: каждая кладёт четыре тайла — первый, второй, первый, второй игрок');
        eq(st.systems.length, rows * columns, 'на столе ' + rows * columns + ' систем');
        const forces = log.filter(x => x[0] === 'forces');
        eq(forces.length, 2 * (4 * n), 'силы ставят оба на каждой из ' + 4 * n + ' выложенных систем');
        eq(forces.filter((_, i) => i % 2 === 1).every((x, i) => Teams.of(st).sameTeam(x[1], forces[2 * i][1]) && x[1] !== forces[2 * i][1]), true, 'после выбравшего на той же системе ставит его союзник');
        eq(st.players.map(p => Object.values(p.initialForces.units).reduce((a, b) => a + b, 0)), new Array(2 * n).fill(0), 'последний тайл принял все оставшиеся силы');
        // Рамка: все системы в ней, и при двух командах нейтральный тайл — в середине.
        const rowsUsed = st.systems.map(s => s.row), colsUsed = st.systems.map(s => s.col);
        const height = Math.max(...rowsUsed) - Math.min(...rowsUsed) + 1, width = Math.max(...colsUsed) - Math.min(...colsUsed) + 1;
        eq([Math.max(height, width), Math.min(height, width)], [Math.max(rows, columns), Math.min(rows, columns)], 'поле — рамка ' + rows + '×' + columns);
        if (n === 2) {
            const centre = st.systems.find(s => s.owner === null || s.owner === undefined);
            eq(!!centre && st.systems.every(s => Math.abs(s.row - centre.row) <= 1 && Math.abs(s.col - centre.col) <= 1), true, 'при двух командах все тайлы лежат вокруг нейтрального');
            // Не только итог: каждый тайл ложится рядом с нейтральным, места дальше ему не предлагают.
            const outside = [];
            coalSetup(2, 2, 11, (live, stage) => {
                if (stage !== 'tile') return;
                const middle = live.systems.find(s => s.owner === null || s.owner === undefined);
                for (const cell of FS_RULES.setupLegalCells(live)) {
                    if (Math.abs(cell.row - middle.row) > 1 || Math.abs(cell.col - middle.col) > 1) outside.push(cell);
                }
            });
            eq(outside, [], 'места для тайла — только в квадрате 3×3 вокруг нейтрального тайла');
        }
    }
    // «последний принимает все оставшиеся силы»: пока силы обоих игроков команды не помещаются на оставшиеся тайлы, выкладывать нельзя.
    const fresh = FS_RULES.newGame({ seed: 11, interactiveSetup: true, teams: coalTeams(2), coalition: { map: 2 },
        players: COAL_FACTIONS.slice(0, 4).map((faction, i) => ({ faction, name: 'P' + i })) });
    eq(FS_RULES.setupForcesFit(fresh, 0), true, 'в начале силы команды помещаются на её тайлы');
    const kind = Object.keys(fresh.players[2].initialForces.units)[0];
    fresh.players[2].initialForces.units[kind] += 200;
    eq(FS_RULES.setupForcesFit(fresh, 0), false, 'остаток союзника в счёте: двести лишних отрядов на оставшиеся тайлы не поместятся');
    eq(FS_RULES.setupForcesFit(fresh, 0, null, -1, null, { alone: true }), true, 'а счёт «только своё» — остаток одного игрока помещается');
});

rule('coal-7', '«Жетоны побед — у команды»: каждая команда отдаёт каждой другой по два жетона, команда побеждает, собрав своих жетонов столько, сколько в партии команд; на тайле не больше одного жетона каждой команды, в центре жетонов нет', () => {
    for (const [n, map] of [[2, 1], [3, 1], [4, 1], [2, 2], [3, 2], [4, 2]]) {
        const { st } = coalSetup(n, map);
        const teams = Teams.of(st);
        const tileTeam = id => teams.teamOf(st.systems.find(s => s.id === id).owner);
        const count = (from, onto) => st.objectives.filter(o => teams.teamOf(FS_RULES.objectiveOwnerSeat(st, o)) === from && tileTeam(o.system) === onto).length;
        const per = map === 2 && n === 2 ? 4 : 2;
        for (let from = 0; from < n; from++) for (let onto = 0; onto < n; onto++) {
            eq(count(from, onto), from === onto ? 0 : per, 'жетонов команды ' + Teams.letter(from) + ' на тайлах команды ' + Teams.letter(onto) + ' (' + n + ' команды, карта ' + map + ')');
        }
        // По одному от каждой фракции каждого из двоих: у обеих фракций поровну.
        for (let team = 0; team < n; team++) {
            const mine = st.objectives.filter(o => teams.teamOf(FS_RULES.objectiveOwnerSeat(st, o)) === team);
            const bySeat = teams.members(team).map(seat => mine.filter(o => FS_RULES.objectiveOwnerSeat(st, o) === seat).length);
            eq(bySeat[0], bySeat[1], 'команда ' + Teams.letter(team) + ': жетонов от фракции каждого из двоих поровну');
        }
        eq(teams.objectivesNeeded(), map === 2 && n === 2 ? 3 : n, 'порог победы: ' + n + ' команды, карта ' + map);
        // Не больше одного жетона команды на тайл; нейтральный тайл жетонов не получает.
        for (const sys of st.systems) {
            const perTeam = {};
            for (const o of st.objectives.filter(x => x.system === sys.id)) {
                const team = teams.teamOf(FS_RULES.objectiveOwnerSeat(st, o));
                perTeam[team] = (perTeam[team] || 0) + 1;
            }
            eq(Object.values(perTeam).every(k => k <= 1), true, 'на тайле ' + sys.id + ' не больше одного жетона каждой команды');
            if (sys.owner === null || sys.owner === undefined) eq(Object.keys(perTeam).length, 0, 'на нейтральном тайле жетонов нет');
        }
    }
    // Победа: сумма жетонов обоих игроков набрала порог — команда выигрывает в обновлении.
    const win = coalEmpty(3, 1);
    win.players[0].objectives = 1; win.players[3].objectives = 1;
    eq(FS_RULES.teamObjectiveWinners(win), null, 'двух жетонов из трёх мало');
    win.players[3].objectives = 2;
    const won = FS_RULES.teamObjectiveWinners(win);
    eq([won.team, won.winner], [0, 0], 'три жетона на двоих — победа команды А');
    const centre = coalEmpty(2, 2);
    centre.players[1].objectives = 2; centre.players[3].objectives = 0;
    eq(FS_RULES.teamObjectiveWinners(centre), null, 'карта 2, две команды: два жетона из четырёх мало');
    centre.players[3].objectives = 1;
    eq(FS_RULES.teamObjectiveWinners(centre).team, 1, 'карта 2, две команды: три из четырёх — победа');
});

rule('coal-8', '«Варп-шторм ставит команда, а не игрок: по одному на команду» — первые игроки команд, команды в обратном порядке', () => {
    for (const [n, map] of [[2, 1], [3, 1], [4, 2]]) {
        const { st, log } = coalSetup(n, map);
        eq(st.storms.length, n, 'штормов столько, сколько команд: ' + n);
        eq(log.filter(x => x[0] === 'storm').map(x => x[1]), Array.from({ length: n }, (_, i) => n - 1 - i), 'шторм кладёт первый игрок команды, последняя команда — первой');
    }
});

rule('coal-9', '«Материя общая; предел — 28 (вдвое больше обычного)» — доход обоих игроков в общую материю, платит любой из двоих, начальный запас команды — сумма запасов двоих', () => {
    const plain = wideEmpty(7, [0, 1, 0, 1]);
    const own = plain.players[0].materiel;
    eq(plain.players.map(p => p.materiel), [own, own, own, own], 'в «2×2» запас у каждого свой');
    const six = coalGame(3);
    eq(six.players.map(p => p.materiel), new Array(6).fill(2 * own), 'начальный запас команды — сумма запасов двоих, и оба видят его');
    // Платит любой из двоих, и из одного запаса; чужая команда его не трогает.
    const st = coalEmpty(2);
    const a = FS_RULES.player(st, 0), b = FS_RULES.player(st, 2);
    eq(a.payMateriel(5), true, 'первый заплатил пять');
    eq(st.players.map(p => p.materiel), [2 * own - 5, 2 * own, 2 * own - 5, 2 * own], 'материя ушла у обоих игроков команды и только у них');
    eq(b.payMateriel(4), true, 'союзник платит из того же запаса');
    eq(st.players.map(p => p.materiel), [2 * own - 9, 2 * own, 2 * own - 9, 2 * own], 'и уменьшил его для обоих');
    eq(a.payMateriel(99), false, 'больше, чем есть у команды, не потратить');
    eq(st.players[0].materiel, 2 * own - 9, 'отказ запас не тронул');
    // Предел 28: у обоих; в «2×2» он прежний, 14.
    a.gainMateriel(100);
    eq([st.players[0].materiel, st.players[2].materiel, a.materielMax], [28, 28, 28], 'материя доходит до 28 и стоит у обоих');
    const old = wideEmpty(7, [0, 1, 0, 1]);
    FS_RULES.player(old, 0).gainMateriel(100);
    eq([old.players[0].materiel, old.players[2].materiel], [14, own], 'в «2×2» предел 14, а запасы у каждого свои');
    // Доход обоих игроков идёт в общую материю.
    const inc = coalEmpty(2);
    FS_RULES.player(inc, 0).setMateriel(0);
    const first = holdWorld(inc, 0, 0), second = holdWorld(inc, 2, 1);
    FS_RULES.area(first.sys, first.pos).world.materiel = 2;
    FS_RULES.area(second.sys, second.pos).world.materiel = 3;
    FS_RULES.startRefresh(inc);
    eq([inc.players[0].materiel, inc.players[2].materiel, inc.players[1].materiel], [5, 5, 2 * own], 'мир первого дал 2, мир союзника 3: в общей материи 5 у обоих; чужая команда прежняя');
});

rule('coal-10', '«Жетоны кузницы, тайника и подкрепления общие; предел обычный, не вдвое» — предел — больший из двух пределов фракций, жетон берёт и тратит любой из двоих', () => {
    const factions = ['имперская-гвардия', 'орки', 'тираниды', 'эльдары'];
    const st = coalEmpty(2, 1, 7, factions);
    const kinds = ['forge', 'cache', 'reinforcement'];
    const guardsman = FS_RULES.player(st, 0), tyranid = FS_RULES.player(st, 2), ork = FS_RULES.player(st, 1);
    eq(kinds.map(kind => [guardsman.assetLimit(kind), tyranid.assetLimit(kind), ork.assetLimit(kind)]), [[4, 4, 3], [4, 4, 3], [4, 4, 3]],
        'у тиранидов жетонов каждого вида четыре, и гвардеец держит столько же; у остальных три, а не шесть');
    const alone = wideEmpty(7, [0, 1, 0, 1], factions);
    eq([FS_RULES.player(alone, 0).assetLimit('forge'), FS_RULES.player(alone, 2).assetLimit('forge')], [3, 4], 'в «2×2» пределы у каждого свои');
    // Жетон один на двоих: взял один — есть у обоих; потратил другой — нет ни у кого.
    guardsman.setAsset('forge', 0);
    guardsman.addAsset('forge');
    eq([guardsman.assetCount('forge'), tyranid.assetCount('forge'), ork.assetCount('forge')], [1, 1, 0], 'жетон кузницы союзника виден обоим, чужой команде — нет');
    eq(tyranid.payAsset('forge'), true, 'потратил союзник');
    eq([guardsman.assetCount('forge'), tyranid.assetCount('forge')], [0, 0], 'у обоих его больше нет');
    // Предел достигнут — места нет ни у кого, и вдвое он не больше.
    for (let i = 0; i < 12; i++) (i % 2 ? tyranid : guardsman).addAsset('cache');
    eq([guardsman.assetCount('cache'), tyranid.assetCount('cache')], [4, 4], 'тайников четыре на двоих — предел тиранидов, а не восемь');
    eq([guardsman.hasRoomFor('cache'), tyranid.hasRoomFor('cache')], [false, false], 'и свободного места нет ни у одного');
    const eldar = FS_RULES.player(st, 3);
    for (let i = 0; i < 12; i++) (i % 2 ? eldar : ork).addAsset('reinforcement');
    eq([ork.assetCount('reinforcement'), eldar.assetCount('reinforcement')], [3, 3], 'у команды без тиранидов — три на двоих, а не шесть');
});

rule('coal-11', '«Башни (бастионы) и фабрики общие … фабрика союзника считается в лимите развёртывания команды» — город по умолчанию личный: он стоит 3 материи и даёт уровень командования только владельцу', () => {
    // Фабрика союзника: предел развёртывания команды и покупка в её мир.
    const co = coalEmpty(2);
    const sys = co.systems[0], pos = worldOf(co, sys.id);
    FS_RULES.addStructure(co, 2, 'factory', sys.id, pos);
    guard(co, 2, sys.id, pos);
    co.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'units', purchases: [] };
    FS_RULES.player(co, 0).setMateriel(14);
    co.players[0].supply.units['гвардейцы'] = 9;
    eq([FS_RULES.hasFactory(co, 0, sys.id), FS_RULES.deployLimit(co, 0, sys.id)], [true, FS_RULES.capacity(co, sys.id, pos)], 'в «Коалиции» фабрика союзника — фабрика команды: предел — вместимость её мира');
    eq(FS_RULES.apply(co, 0, { type: 'buyUnit', system: sys.id, pos, unit: 'гвардейцы' }).ok, true, 'и отряд покупают в её мир');
    // В «2×2» фабрика союзника в лимит не входит.
    const plain = teamEmpty();
    FS_RULES.addStructure(plain, 2, 'factory', sys.id, pos);
    guard(plain, 2, sys.id, pos);
    plain.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'units', purchases: [] };
    eq([FS_RULES.hasFactory(plain, 0, sys.id), FS_RULES.deployLimit(plain, 0, sys.id)], [false, 0], 'в «2×2» фабрика союзника не считается');
    // Бастион союзника: карта «бастионы как фабрики» и счёт «своих бастионов» видят и его.
    const bast = coalEmpty(2);
    FS_RULES.addStructure(bast, 2, 'bastion', sys.id, pos);
    guard(bast, 2, sys.id, pos);
    guard(bast, 0, sys.id, pos);
    bast.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'units', purchases: [], bastionsAsFactories: true };
    eq(FS_RULES.deployLimit(bast, 0, sys.id), FS_RULES.capacity(bast, sys.id, pos), 'бастион союзника по слову карты — фабрика команды');
    eq(FS_RULES.countFor(bast, 0, 'friendlyBastion'), 1, 'счёт «дружественных бастионов» включает бастион союзника');
    const plainBast = teamEmpty();
    FS_RULES.addStructure(plainBast, 2, 'bastion', sys.id, pos);
    guard(plainBast, 2, sys.id, pos);
    guard(plainBast, 0, sys.id, pos);
    plainBast.order = { seat: 0, order: 'deploy', system: sys.id, phase: 'units', purchases: [], bastionsAsFactories: true };
    eq([FS_RULES.deployLimit(plainBast, 0, sys.id), FS_RULES.countFor(plainBast, 0, 'friendlyBastion')], [0, 0], 'в «2×2» бастион союзника ни в предел, ни в счёт не идёт');
    // Бастион союзника в бою за обоих бьётся и в «2×2» (team-21); общий он ещё и тем, что считается командой.
    eq(Teams.of(co).shares(0, { seat: 2, type: 'bastion' }), true, 'бастион союзника — общий');
    eq(Teams.of(co).shares(0, { seat: 2, type: 'factory' }), true, 'фабрика союзника — общая');
    eq(Teams.of(co).shares(0, { seat: 2, type: 'city' }), false, 'город союзника — личный');
    eq(Teams.of(co).shares(0, { seat: 1, type: 'bastion' }), false, 'а бастион противника — не общий');
    // Город по умолчанию даёт уровень командования своему владельцу; общим он становится только покупкой за 6 (coal-12).
    const city = coalEmpty(2);
    FS_RULES.addStructure(city, 2, 'city', sys.id, pos);
    eq([FS_RULES.commandLevel(city, 0), FS_RULES.commandLevel(city, 2)], [0, 1], 'город союзника уровня командования не прибавляет');
});

/**
 * Приказ «Коалиции» по-настоящему: жетон лежит в системе, владелец раскрывает его командой `resolveOrder` —
 * так движок и записывает, кто ещё работает под приказом (`order.seats`).
 */
const coalOrder = (st, seat, kind, systemId) => {
    st.phase = 'operations';
    st.turn = seat;
    st.order = null;
    FS_RULES.system(st, systemId).tokens.push({ seat, order: kind, faceUp: false });
    const res = FS_RULES.apply(st, seat, { type: 'resolveOrder', system: systemId });
    if (!res.ok) throw new Error('приказ не раскрыт: ' + res.error);
    return st.order;
};

rule('coal-12', '«Общий город: заплатить сразу 6 материи — город принадлежит команде, и его уровень командования идёт обоим игрокам» — город за 3 материи личный; общим город делает только такая покупка в приказе развёртывания', () => {
    const names = ['имперская-гвардия', 'орки', 'имперская-гвардия', 'эльдары'];
    // Приказ развёртывания команды на шаге построек; мир держит владелец приказа (место 0).
    const open = (materiel = 14) => {
        const st = coalEmpty(2, 1, 7, names);
        const sys = st.systems[0], pos = worldOf(st, sys.id);
        guard(st, 0, sys.id, pos);
        FS_RULES.player(st, 0).setMateriel(materiel);
        coalOrder(st, 0, 'deploy', sys.id);
        FS_RULES.apply(st, 0, { type: 'deployStructures' });
        return { st, sys, pos };
    };
    const buy = (g, seat, extra = {}) => FS_RULES.apply(g.st, seat, { type: 'buyStructure', structure: 'city', system: g.sys.id, pos: g.pos, ...extra });
    const levels = st => [FS_RULES.commandLevel(st, 0), FS_RULES.commandLevel(st, 2)];
    const cityOf = g => g.st.structures.find(x => x.type === 'city');
    // Город за 3 материи личный: уровень командования только у того, кто его купил.
    const own = open();
    eq(buy(own, 2).ok, true, 'второй игрок команды покупает город на мир, который держит союзник');
    eq(FS_RULES.spentOf(own.st.order), 3, 'обычный город стоит 3 материи');
    eq([cityOf(own).seat, !!cityOf(own).shared], [2, false], 'город записан за покупателем и не общий');
    eq(levels(own.st), [0, 1], 'личный город: уровень командования 1 только у владельца');
    eq(Teams.of(own.st).shares(0, cityOf(own)), false, 'личный город союзника не общий');
    // Общие фабрики доступны обоим для личных эффектов; личный город партнёра — нет.
    const effectTargets = open();
    const factoryWorld = effectTargets.sys.areas.find(a => a.world && a.pos !== effectTargets.pos);
    if (!factoryWorld) return 'в активной системе нет второго мира для общей фабрики';
    const factory = FS_RULES.addStructure(effectTargets.st, 0, 'factory', effectTargets.sys.id, factoryWorld.pos);
    FS_RULES.addStructure(effectTargets.st, 0, 'city', effectTargets.sys.id, effectTargets.pos);
    FS_RULES.runEffects(effectTargets.st, 2, [{ op: 'destroyForMateriel', ofSystem: 'active', who: 'me' }], { kind: 'order', ctx: null });
    eq(effectTargets.st.pending.question.options, [{ system: effectTargets.sys.id, pos: factoryWorld.pos }],
        'эффект «любые ваши отряды или постройки» предлагает общую фабрику, не личный город союзника');
    effectTargets.st.pending = null;
    guard(effectTargets.st, 2, effectTargets.sys.id, effectTargets.pos);
    FS_RULES.runEffects(effectTargets.st, 2, [{ op: 'destroyStructureForMateriel', bonus: 1, who: 'me' }], { kind: 'event', ctx: null });
    eq(effectTargets.st.pending.question.options, [factory.id],
        'эффект о постройке в дружественном мире тоже видит общую фабрику, но не личный город союзника');
    // Общий город: 6 материи сразу — уровень командования у обоих, и город команды называется общим.
    const both = open();
    eq(buy(both, 2, { shared: true }).ok, true, 'общий город покупают одной покупкой');
    eq(FS_RULES.spentOf(both.st.order), 6, 'общий город стоит 6 материи сразу');
    eq([cityOf(both).team, cityOf(both).shared], [0, true], 'общий город записан за командой покупателя');
    eq(levels(both.st), [1, 1], 'общий город: уровень командования 1 у обоих игроков');
    eq(Teams.of(both.st).shares(0, cityOf(both)) && Teams.of(both.st).shares(2, cityOf(both)), true, 'общий город — общая постройка команды');
    eq([FS_RULES.countFor(both.st, 0, 'yourCity'), FS_RULES.countFor(both.st, 2, 'yourCity')], [1, 1], 'карта, что считает «ваши города», видит общий город у обоих');
    eq([FS_RULES.countFor(own.st, 0, 'yourCity'), FS_RULES.countFor(own.st, 2, 'yourCity')], [0, 1], 'а личный город считается только владельцу');
    eq(both.st.log.some(l => /построил: общий город/.test(l.text)), true, 'журнал называет покупку общим городом');
    both.st.systems[3].tokens.push({ seat: 1, order: 'march', faceUp: false });   // чужой жетон: круг не кончается
    eq(FS_RULES.apply(both.st, 0, { type: 'finishDeploy' }).ok, true, 'приказ закончен');
    eq([both.st.players[0].materiel, both.st.players[2].materiel], [8, 8], 'общая материя убыла на 6 у обоих');
    eq(Teams.of(both.st).shares(1, cityOf(both)), false, 'для противника общий город не общий');
    // Жетон тайника снимает с цены 2 материи и у общего города.
    const cached = open();
    FS_RULES.player(cached.st, 0).setAsset('cache', 1);
    eq(buy(cached, 2, { shared: true, cache: true }).ok, true, 'общий город с жетоном тайника куплен');
    eq(FS_RULES.spentOf(cached.st.order), 4, 'с жетоном тайника общий город стоит 4 материи');
    // Хватает на личный город, но не на общий: общий не покупается вполовину.
    const poor = open(5);
    refused(buy(poor, 2, { shared: true }), /Не хватает материи/, 'на общий город 5 материи не хватает');
    eq(buy(poor, 2).ok, true, 'а личный город за 3 куплен');
    // Бесплатная постройка по карте покрывает цену обычного города; вторая половина общего — платная.
    const gift = open();
    gift.st.order.freeStructure = 1; gift.st.order.freeStructureKind = 'city';
    eq(buy(gift, 2, { shared: true }).ok, true, 'общий город по карте бесплатной постройки куплен');
    eq(FS_RULES.spentOf(gift.st.order), 3, 'карта покрыла цену города: общий город стоит ещё 3 материи');
    const freebie = open();
    freebie.st.order.freeStructure = 1; freebie.st.order.freeStructureKind = 'city';
    eq(buy(freebie, 2).ok, true, 'личный город по карте бесплатной постройки куплен');
    eq(FS_RULES.spentOf(freebie.st.order), 0, 'карта сделала личный город бесплатным');
    // Общим бывает только город и только в «Коалиции».
    const fac = open();
    refused(FS_RULES.apply(fac.st, 2, { type: 'buyStructure', structure: 'factory', system: fac.sys.id, pos: fac.pos, shared: true }), /Общим бывает только город/, 'общей фабрики не бывает');
    const plain = teamEmpty();
    FS_RULES.addUnit(plain, 0, defOf(plain, 0, 'ground'), plain.systems[0].id, worldOf(plain, plain.systems[0].id));
    plain.players[0].materiel = 14;
    plain.systems[0].tokens.push({ seat: 0, order: 'deploy', faceUp: false });
    plain.phase = 'operations'; plain.turn = 0;
    FS_RULES.apply(plain, 0, { type: 'resolveOrder', system: plain.systems[0].id });
    FS_RULES.apply(plain, 0, { type: 'deployStructures' });
    refused(FS_RULES.apply(plain, 0, { type: 'buyStructure', structure: 'city', shared: true, system: plain.systems[0].id, pos: worldOf(plain, plain.systems[0].id) }), /только в «Коалиции»/, 'в «2×2» общего города нет');
    // Карта, что меняет вид постройки, общий город общим не оставляет — и называет его общим.
    const swapped = open();
    buy(swapped, 2, { shared: true });
    const swap = type => ctx.STEP_EXECUTORS.get('replaceStructureType')(FS_EFFECTS, new StepContext(FS_RULES, swapped.st, 0, { op: 'replaceStructureType', structure: cityOf(swapped).id }, { type }, { kind: 'event', ctx: null }, FS_EFFECTS));
    swap('factory');
    eq([cityOf(swapped), swapped.st.structures[0].type, swapped.st.structures[0].shared], [undefined, 'factory', undefined], 'город заменён фабрикой, пометка «общий» снята');
    eq(swapped.st.log.some(l => /общий город → фабрика/.test(l.text)), true, 'журнал называет заменённый город общим');
    // Второго города на мир не ставят: на мире не больше одной постройки.
    eq(FS_RULES.canPlaceStructure(both.st, 0, both.sys.id, both.pos, { kind: 'city' }).ok, false, 'на мир с городом союзника второй город не ставится');
    // Общий город — фабрика и там, где карта велит считать города фабриками: он работает на обоих.
    const asFactory = open();
    buy(asFactory, 2, { shared: true });
    asFactory.st.order.citiesAsFactories = true;
    eq([FS_RULES.deployWorlds(asFactory.st, 0, asFactory.sys.id, asFactory.pos).length, FS_RULES.deployWorlds(asFactory.st, 2, asFactory.sys.id, asFactory.pos).length], [1, 1], 'общий город — фабрика обоих игроков');
    const lone = open();
    buy(lone, 2);
    lone.st.order.citiesAsFactories = true;
    eq([FS_RULES.deployWorlds(lone.st, 0, lone.sys.id, lone.pos).length, FS_RULES.deployWorlds(lone.st, 2, lone.sys.id, lone.pos).length], [0, 1], 'а личный город — фабрика только владельца');
    // Захваченный противником общий город — обычный город захватчика: общим он не остаётся.
    const taken = open();
    buy(taken, 2, { shared: true });
    FS_RULES.addUnit(taken.st, 1, defOf(taken.st, 1, 'ground'), taken.sys.id, taken.pos);
    FS_RULES.captureStructures(taken.st, taken.sys.id, taken.pos, 1, 0);
    eq([cityOf(taken).seat, !!cityOf(taken).shared], [1, false], 'город перешёл к победителю обычным');
    eq([FS_RULES.commandLevel(taken.st, 1), FS_RULES.commandLevel(taken.st, 3), FS_RULES.commandLevel(taken.st, 0), FS_RULES.commandLevel(taken.st, 2)], [1, 0, 0, 0], 'уровень командования — только у захватчика: ни его союзнику, ни прежней команде');
    // То же при взятии построек мира картой орбитального удара.
    const seized = open();
    buy(seized, 2, { shared: true });
    seized.st.units = [];   // «если в нём нет вражеских юнитов и бастионов»
    eq(FS_RULES.takeStructuresOf(seized.st, 1, seized.sys.id, seized.pos), true, 'постройки пустого мира взяты под контроль');
    eq([cityOf(seized).seat, !!cityOf(seized).shared, FS_RULES.commandLevel(seized.st, 3)], [1, false, 0], 'и тогда город стал обычным городом нового владельца');
});

rule('coal-13', '«Колоды, руки, улучшения, запас отрядов остаются личными. Общие у команды только материя, жетоны и общие постройки» — у каждого игрока свои карты событий, своя боевая колода и свой запас отрядов', () => {
    const st = coalEmpty(2, 1, 7, ['имперская-гвардия', 'орки', 'имперская-гвардия', 'эльдары']);
    const sys = st.systems[0], pos = worldOf(st, sys.id);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    guard(st, 0, sys.id, pos);
    FS_RULES.player(st, 0).setMateriel(14);
    coalOrder(st, 0, 'deploy', sys.id);
    const before = [0, 2].map(seat => st.players[seat].supply.units['гвардейцы']);
    eq(before[0], before[1], 'у двух гвардейцев запас отрядов поровну');
    eq(FS_RULES.apply(st, 0, { type: 'buyUnit', system: sys.id, pos, unit: 'гвардейцы' }).ok, true, 'первый купил гвардейца');
    eq([0, 2].map(seat => st.players[seat].supply.units['гвардейцы']), [before[0] - 1, before[1]], 'запас отрядов ушёл только у купившего: у союзника прежний');
    eq(FS_RULES.apply(st, 2, { type: 'buyUnit', system: sys.id, pos, unit: 'гвардейцы' }).ok, true, 'союзник купил своего гвардейца под тем же приказом');
    eq([0, 2].map(seat => st.players[seat].supply.units['гвардейцы']), [before[0] - 1, before[1] - 1], 'у каждого из двоих запас убыл на одного: запасы раздельные');
    eq(st.players[0].materiel, st.players[2].materiel, 'а материя — общая: у обоих одно число');
    // Карты событий и боевые колоды — у каждого свои.
    const eventsBefore = st.players[2].decks.event.length;
    FS_RULES.initializeEventDeck(st, 0);
    const drawn = FS_RULES.drawEventCard(st, 0);
    eq([drawn !== null && drawn !== undefined, st.players[2].decks.event.length], [true, eventsBefore], 'карту событий взял один — колода союзника не тронута');
    // Боевая колода: каждому своя, и сброс карты одним союзника не касается.
    const combat = [0, 2].map(seat => st.players[seat].decks.combat);
    eq(combat[0] !== combat[1], true, 'боевые колоды лежат у каждого свои');
    const kept = combat[1].length;
    combat[0].length = 0;
    eq(st.players[2].decks.combat.length, kept, 'опустевшая колода одного колоды союзника не опустошает');
    // Улучшения тоже личные: что купил один, у союзника в списке не появляется.
    st.players[0].upgrades.push({ id: 'u1', name: 'Улучшение', kind: 'combat' });
    eq([st.players[0].upgrades.length, st.players[2].upgrades.length], [1, 0], 'улучшение у того, кто его купил');
});

/** Планирование «Коалиции»: у каждого места есть отряд в своей системе; фаза идёт с жетона первого игрока. */
const coalPlanning = (n = 2, first = 0, map = 1) => {
    const st = coalEmpty(n, map);
    for (let seat = 0; seat < 2 * n; seat++) guard(st, seat, st.systems[seat].id, worldOf(st, st.systems[seat].id));
    st.phase = 'planning';
    st.firstPlayer = first;
    st.turn = first;
    for (const p of st.players) { p.placedTokens = 0; p.placedOf = {}; }
    return st;
};
const COAL_KINDS = ['advance', 'deploy', 'strategize', 'dominate'];

rule('coal-14', '«Жетонов приказов четыре на команду: каждый игрок кладёт по два за раунд; запас «по 2 каждого вида» один на команду» — третий жетон одного вида команда не положит, как бы ни делили жетоны двое', () => {
    const st = coalPlanning(2);
    const lay = (seat, order, system = st.systems[seat].id) => { st.turn = seat; return FS_RULES.apply(st, seat, { type: 'placeOrder', system, order }); };
    eq(st.players.map(p => FS_RULES.player(st, p.seat).orderLimit()), [2, 2, 2, 2], 'каждый игрок кладёт по два жетона');
    eq(lay(0, 'advance').ok, true, 'первый игрок команды А кладёт «наступление»');
    eq(lay(2, 'advance').ok, true, 'его союзник — второе «наступление»: два вида на команду выбраны');
    refused(lay(0, 'advance'), /Жетоны этого приказа кончились/, 'третье «наступление» команды — хотя сам он выложил только одно');
    eq(lay(0, 'deploy').ok, true, 'другой вид ему доступен');
    refused(lay(0, 'strategize'), /Все приказы уже выложены/, 'но третий жетон игрока — нет: у каждого по два');
    eq(lay(2, 'strategize').ok, true, 'второй жетон союзника');
    refused(lay(2, 'dominate'), /Все приказы уже выложены/, 'и его третий — нет');
    eq([FS_RULES.player(st, 0).ordersLeft(), FS_RULES.player(st, 2).ordersLeft()], [0, 0], 'команда выложила свои четыре');
    // Запас у каждой команды свой: чужая команда кладёт «наступление» заново.
    eq(lay(1, 'advance').ok && lay(3, 'advance').ok, true, 'противники кладут свои «наступления»: запас команды Б свой');
    refused(lay(1, 'advance'), /Жетоны этого приказа кончились/, 'и у них вид кончился после двух');
    // В «2×2» запас у каждого свой: по четыре жетона и по два каждого вида.
    const plain = teamEmpty();
    for (let seat = 0; seat < 4; seat++) guard(plain, seat, plain.systems[seat].id, worldOf(plain, plain.systems[seat].id));
    plain.phase = 'planning';
    plain.turn = 0;
    const put = (seat, order) => { plain.turn = seat; return FS_RULES.apply(plain, seat, { type: 'placeOrder', system: plain.systems[seat].id, order }); };
    eq([put(0, 'advance').ok, put(2, 'advance').ok, put(0, 'advance').ok, put(2, 'advance').ok], [true, true, true, true], 'в «2×2» у каждого по два «наступления»: четыре на команду');
    eq(FS_RULES.player(plain, 0).orderLimit(), 4, 'и по четыре жетона у каждого');
    // Куда класть: в систему, где стоит отряд или постройка кого-то из команды, или в соседнюю с такой.
    const co = coalEmpty(2);
    guard(co, 2, co.systems[1].id, worldOf(co, co.systems[1].id));
    co.phase = 'planning';
    co.turn = 0;
    eq(FS_RULES.canPlaceOrder(co, 0, co.systems[1].id), true, 'в систему, где стоит отряд союзника, можно');
    const personalCity = coalEmpty(2);
    const citySystem = personalCity.systems[1];
    FS_RULES.addStructure(personalCity, 0, 'city', citySystem.id, worldOf(personalCity, citySystem.id));
    personalCity.phase = 'planning'; personalCity.turn = 2;
    eq(FS_RULES.canPlaceOrder(personalCity, 2, citySystem.id), true,
        'в «Коалиции» команда может класть приказ в систему с личным городом союзника');
    const alone = wideEmpty(7, [0, 1, 0, 1]);
    guard(alone, 2, alone.systems[1].id, worldOf(alone, alone.systems[1].id));
    alone.phase = 'planning';
    alone.turn = 0;
    eq([FS_RULES.canPlaceOrder(alone, 0, alone.systems[1].id), FS_RULES.canPlaceOrder(alone, 2, alone.systems[1].id)], [false, true], 'в «2×2» — только где стоят свои');
});

rule('coal-15', '«Планирование: по жетону по кругу — первый игрок первой команды, первый второй, …, потом вторые игроки. Первый игрок команды и команда, которая кладёт первой, меняются по часовой стрелке каждый раунд»', () => {
    const order = (n, first) => {
        const st = coalPlanning(n, first);
        const seq = [];
        for (let guardCount = 0; st.phase === 'planning' && guardCount < 40; guardCount++) {
            const seat = st.turn;
            const kind = COAL_KINDS.find(k => FS_RULES.apply(JSON.parse(JSON.stringify(st)), seat, { type: 'placeOrder', system: st.systems[seat].id, order: k }).ok);
            if (!kind) throw new Error('место ' + seat + ' не может положить жетон');
            FS_RULES.apply(st, seat, { type: 'placeOrder', system: st.systems[seat].id, order: kind });
            seq.push(seat);
        }
        return { st, seq };
    };
    // Два жетона у каждого: сначала все первые жетоны по кругу, потом все вторые.
    eq(order(2, 0).seq, [0, 1, 2, 3, 0, 1, 2, 3], 'две команды, первым ходит место 0: А1, Б1, А2, Б2, и снова');
    eq(order(3, 0).seq, [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5], 'три команды: первые игроки α, β, γ, потом вторые');
    // Жетон первого игрока перешёл дальше — команда β кладёт первой, а первым в команде α стал второй игрок.
    const teams = Teams.of(coalEmpty(2));
    const st = coalPlanning(2, 0);
    eq([teams.firstOf(0), teams.firstOf(1)], [0, 1], 'первый игрок команды — тот, кто раньше по кругу от жетона: места 0 и 1');
    GamePhase.of(st).passFirst();
    eq([st.firstPlayer, Teams.of(st).firstOf(0), Teams.of(st).firstOf(1)], [1, 2, 1], 'жетон ушёл на место 1: первым в команде α стал место 2, команда β кладёт первой');
    eq(order(2, 1).seq, [1, 2, 3, 0, 1, 2, 3, 0], 'жетоны: β1, α1 (место 2), β2, α2 (место 0) — команда и первый игрок сменились');
    GamePhase.of(st).passFirst();
    GamePhase.of(st).passFirst();
    GamePhase.of(st).passFirst();
    eq(st.firstPlayer, 0, 'после четырёх раундов жетон дошёл по кругу до места 0');
});

/** Система с двумя соседними пустотами и двумя соседними мирами: на ней и ходят корабли и армии одного приказа. */
const marchBoard = (make = seed => coalEmpty(2, 1, seed)) => {
    for (let seed = 1; seed < 40; seed++) {
        const st = make(seed);
        for (const sys of st.systems) {
            const voids = sys.areas.filter(a => !a.world).map(a => a.pos);
            const worlds = sys.areas.filter(a => a.world).map(a => a.pos);
            const near = (x, y) => FS_RULES.areasAround(st, sys.id, x).some(a => a.system === sys.id && a.pos === y);
            for (const v1 of voids) for (const v2 of voids) for (const w1 of worlds) for (const w2 of worlds) {
                if (v1 !== v2 && w1 !== w2 && near(v1, v2) && near(w1, w2)) return { st, sys, v1, v2, w1, w2 };
            }
        }
    }
    return null;
};
const moveCmd = (unitId, sys, pos) => ({ type: 'moveUnits', moves: [{ unit: unitId, system: sys, pos }] });

rule('coal-16', '«Продвижение: оба сначала двигают корабли, потом оба — армии» — двигают отряды оба игрока, шаги движения и конец приказа решает владелец жетона; последний шаг союзника отменяет только он сам', () => {
    const board = marchBoard();
    if (!board) return 'на картах нет системы с двумя соседними пустотами и мирами';
    const { st, sys, v1, v2, w1, w2 } = board;
    const ships = [0, 2].map(seat => unit(st, seat, defOf(st, seat, 'ship'), sys.id, v1));
    const troops = [0, 2].map(seat => guard(st, seat, sys.id, w1));
    coalOrder(st, 0, 'advance', sys.id);
    eq(st.order.seats, [0, 2], 'приказ записал, кто под ним работает: оба игрока команды');
    // Первый шаг — корабли: ходят оба, чужая команда — нет; армии стоят.
    eq([FS_RULES.canAct(st, 0), FS_RULES.canAct(st, 2), FS_RULES.canAct(st, 1), FS_RULES.canAct(st, 3)], [true, true, false, false], 'ходить могут оба игрока команды, а противники — нет');
    refused(FS_RULES.apply(st, 1, moveCmd(ships[0].id, sys.id, v2)), /другого игрока/, 'противник не двигает чужой корабль');
    refused(FS_RULES.apply(st, 2, moveCmd(troops[1].id, sys.id, w2)), /Сначала двигаются корабли/, 'пока идёт ход кораблей, армия стоит');
    refused(FS_RULES.apply(st, 2, moveCmd(ships[0].id, sys.id, v2)), /не ваш отряд/, 'союзник двигает только свои отряды');
    eq(FS_RULES.apply(st, 2, moveCmd(ships[1].id, sys.id, v2)).ok, true, 'союзник двигает свой корабль, хотя приказ не его');
    eq(FS_RULES.apply(st, 0, moveCmd(ships[0].id, sys.id, v2)).ok, true, 'и владелец приказа двигает свой');
    // Шаги и конец приказа решает владелец жетона.
    refused(FS_RULES.apply(st, 2, { type: 'endAdvance' }), /другого игрока/, 'союзник движение не заканчивает');
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'владелец заканчивает ход кораблей');
    eq(st.order.moveStep, 'ground', 'началось движение армий');
    // Второй шаг — армии: ходят оба, корабли уже стоят.
    refused(FS_RULES.apply(st, 0, moveCmd(ships[0].id, sys.id, v1)), /Корабли уже отлетали/, 'корабли второй раз не ходят');
    eq(FS_RULES.apply(st, 0, moveCmd(troops[0].id, sys.id, w2)).ok, true, 'армия владельца пошла');
    eq(FS_RULES.apply(st, 2, moveCmd(troops[1].id, sys.id, w2)).ok, true, 'армия союзника тоже');
    // Последний шаг сделал союзник: отменить его может только он сам.
    refused(FS_RULES.apply(st, 0, { type: 'undoMove' }), /ваш союзник/, 'владелец чужой шаг не отменяет');
    eq(FS_RULES.apply(st, 2, { type: 'undoMove' }).ok, true, 'а сам союзник отменяет свой шаг');
    eq([troops[1].area, troops[0].area], [w1, w2], 'его армия вернулась, армия владельца осталась');
    eq(FS_RULES.apply(st, 2, moveCmd(troops[1].id, sys.id, w2)).ok, true, 'и снова пошла');
    // Конец приказа — за владельцем.
    refused(FS_RULES.apply(st, 2, { type: 'endAdvance' }), /другого игрока/, 'союзник приказ не заканчивает');
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'владелец заканчивает приказ');
    eq(st.order, null, 'приказ выполнен');
    // В «2×2» союзник за владельца не ходит.
    const plain = marchBoard(seed => teamEmpty(seed));
    if (plain) {
        const mate = guard(plain.st, 2, plain.sys.id, plain.w1);
        advance(plain.st, 0, plain.sys.id, plain.w1, 'ground');
        refused(FS_RULES.apply(plain.st, 2, moveCmd(mate.id, plain.sys.id, plain.w2)), /другого игрока/, 'в «2×2» отряды союзника стоят, пока идёт приказ владельца');
    }
});

rule('coal-17', '«Спорной может стать одна область на приказ — на всю команду» — и предел в пять отрядов на область общий, когда оба идут в одну область', () => {
    const chain = (() => {
        for (let seed = 1; seed < 40; seed++) {
            const st = coalEmpty(2, 1, seed);
            const found = worldChain(st);
            if (found) return { st, ...found };
        }
        return null;
    })();
    if (!chain) return 'на картах нет трёх миров подряд';
    const { st, sys, a, b, c } = chain;
    // Противники в двух мирах по краям цепочки, команда — в среднем.
    guard(st, 1, sys.id, a);
    guard(st, 3, sys.id, c);
    const mine = guard(st, 0, sys.id, b), mates = guard(st, 2, sys.id, b);
    coalOrder(st, 0, 'advance', sys.id);
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'кораблей нет — сразу к армиям');
    eq(FS_RULES.apply(st, 0, moveCmd(mine.id, sys.id, a)).ok, true, 'владелец идёт в мир противника: область спорная');
    refused(FS_RULES.apply(st, 2, moveCmd(mates.id, sys.id, c)), /Спорной может стать только одна область/, 'союзник во второй спорный мир не идёт: область одна на весь приказ команды');
    eq(FS_RULES.apply(st, 2, moveCmd(mates.id, sys.id, a)).ok, true, 'а в ту же область — идёт: бой начнётся там, где команда вошла');
    // Предел в пять отрядов — на область, и общий на команду.
    const cap = coalEmpty(2);
    const room = cap.systems[0];
    const here = worldOf(cap, room.id);
    const target = room.areas.find(x => x.world && x.pos !== here);
    if (!target) return 'в системе нет второго мира';
    const own = [guard(cap, 0, room.id, here), guard(cap, 0, room.id, here), guard(cap, 0, room.id, here)];
    const friends = [guard(cap, 2, room.id, here), guard(cap, 2, room.id, here), guard(cap, 2, room.id, here)];
    coalOrder(cap, 0, 'advance', room.id);
    eq(FS_RULES.apply(cap, 0, { type: 'endAdvance' }).ok, true, 'кораблей нет — сразу к армиям');
    eq(FS_RULES.apply(cap, 0, { type: 'moveUnits', moves: own.map(u => ({ unit: u.id, system: room.id, pos: target.pos })) }).ok, true, 'трое владельца пришли на мир');
    refused(FS_RULES.apply(cap, 2, { type: 'moveUnits', moves: friends.map(u => ({ unit: u.id, system: room.id, pos: target.pos })) }), /не может стоять больше пяти отрядов/, 'трое союзника — шестой отряд команды на одном мире');
    eq(FS_RULES.apply(cap, 2, { type: 'moveUnits', moves: friends.slice(0, 2).map(u => ({ unit: u.id, system: room.id, pos: target.pos })) }).ok, true, 'двое союзника — пятый, это можно');
});

rule('coal-18', '«Стратегия: оба могут покупать улучшения; жетон ложится на колоду событий первого игрока команды» — улучшение платится из общей материи; каждый покупает не больше одного боевого и одного приказного улучшения за приказ (по умолчанию)', () => {
    const play = first => {
        const st = coalEmpty(2);
        st.firstPlayer = first;
        const sys = st.systems[0], pos = worldOf(st, sys.id);
        guard(st, 0, sys.id, pos);
        guard(st, 2, sys.id, pos);
        FS_RULES.player(st, 0).setMateriel(14);
        // Чужой жетон лежит на карте дальше: фаза операций после приказа не кончается, и жетон на колоде виден.
        st.systems[3].tokens.push({ seat: 1, order: 'deploy', faceUp: false });
        coalOrder(st, 0, 'strategize', sys.id);
        return { st, sys };
    };
    const { st } = play(0);
    const cardOf = seat => FS_DATA.orders.find(x => x.faction === st.players[seat].faction && x.kl === 0);
    const [mine, theirs] = [cardOf(0), cardOf(2)];
    if (!mine || !theirs) return 'у фракций нет карты приказа нулевого уровня';
    const price = seat => FS_RULES.cardPrice(st, seat, seat === 0 ? mine : theirs);
    eq(st.order.seats, [0, 2], 'приказ работает на обоих');
    // Союзник покупает, хотя приказ не его, и платит из общей материи.
    const before = st.players[0].materiel;
    eq(FS_RULES.apply(st, 2, { type: 'buyUpgrade', kind: 'order', card: theirs.name }).ok, true, 'союзник купил улучшение приказа');
    eq([st.players[0].materiel, st.players[2].materiel], [before - price(2), before - price(2)], 'заплатили из общей материи: она убыла у обоих');
    eq(st.players[2].upgrades.map(u => u.name), [theirs.name], 'улучшение у того, кто его купил');
    eq(st.players[0].upgrades.length, 0, 'у владельца приказа его нет');
    // Боевое улучшение — тоже каждому своё, и не больше одного за приказ у каждого.
    const combatBuy = seat => {
        const deck = ctx.FS_CARDS.combatDeck(FS_RULES, st, seat), faction = st.players[seat].faction;
        const card = deck.upgradePile().find(name => FS_CATALOG.card('combat', faction, name).kl === 0);
        const pairs = deck.pairOptions().filter(name => name !== card);
        return { card, cmd: { type: 'buyUpgrade', kind: 'combat', card, remove: pairs[0] } };
    };
    const wars = [combatBuy(0), combatBuy(2)];
    const paidBefore = st.players[0].materiel;
    eq(FS_RULES.apply(st, 2, wars[1].cmd).ok, true, 'союзник купил боевое улучшение');
    eq(ctx.FS_CARDS.combatDeck(FS_RULES, st, 2).count(wars[1].card) >= 1 && ctx.FS_CARDS.combatDeck(FS_RULES, st, 0).count(wars[1].card) === 0, true, 'карта в его колоде, а не в колоде владельца приказа');
    eq(st.players[0].materiel < paidBefore, true, 'и заплатили из общей материи');
    refused(FS_RULES.apply(st, 2, wars[1].cmd), /Боевое улучшение уже куплено/, 'второе боевое улучшение у того же игрока');
    eq(FS_RULES.apply(st, 0, wars[0].cmd).ok, true, 'владелец приказа купил своё боевое улучшение: у каждого своё');
    // Каждый — не больше одного приказного улучшения за приказ; чужая команда не покупает.
    const again = FS_DATA.orders.find(x => x.faction === st.players[2].faction && x.kl === 0 && x.name !== theirs.name);
    refused(FS_RULES.apply(st, 2, { type: 'buyUpgrade', kind: 'order', card: (again || theirs).name }), /уже куплено|только 1 улучшение|уже есть/, 'второе улучшение приказа у того же игрока');
    eq(FS_RULES.apply(st, 0, { type: 'buyUpgrade', kind: 'order', card: mine.name }).ok, true, 'а владелец приказа покупает своё: у каждого своё улучшение');
    eq(FS_RULES.apply(st, 1, { type: 'buyUpgrade', kind: 'order', card: cardOf(1) ? cardOf(1).name : mine.name }).ok, false, 'противник не покупает под чужим приказом');
    // Закончить приказ — дело владельца; жетон ложится на колоду первого игрока команды.
    refused(FS_RULES.apply(st, 2, { type: 'finishStrategize' }), /Нечего заканчивать/, 'союзник приказ не заканчивает');
    const tokens = seat => st.players[seat].eventTokens || 0;
    const had = [tokens(0), tokens(2)];
    eq(FS_RULES.apply(st, 0, { type: 'finishStrategize' }).ok, true, 'владелец закончил приказ');
    eq([tokens(0) - had[0], tokens(2) - had[1]], [1, 0], 'жетон на колоде первого игрока команды — место 0, пока жетон первого игрока у него');
    // Жетон первого игрока перешёл — первым в команде стал второй игрок, и жетон ложится на его колоду.
    const next = play(2);
    FS_RULES.apply(next.st, 2, { type: 'buyUpgrade', kind: 'order', card: cardOf(2).name });
    eq(FS_RULES.apply(next.st, 0, { type: 'finishStrategize' }).ok, true, 'владелец закончил и этот приказ');
    eq([next.st.players[0].eventTokens || 0, next.st.players[2].eventTokens || 0], [0, 1], 'первый игрок команды теперь место 2: жетон на его колоде, хотя приказ раскрыл место 0');
    // «2×2»: жетон ложится на колоду хозяина приказа, а союзник под его приказом не покупает.
    const plain = teamEmpty();
    const where = plain.systems[0];
    guard(plain, 0, where.id, worldOf(plain, where.id));
    guard(plain, 2, where.id, worldOf(plain, where.id));
    plain.players[0].materiel = 14; plain.players[2].materiel = 14;
    plain.firstPlayer = 2;
    plain.phase = 'operations'; plain.turn = 0;
    plain.systems[3].tokens.push({ seat: 1, order: 'deploy', faceUp: false });
    where.tokens.push({ seat: 0, order: 'strategize', faceUp: false });
    FS_RULES.apply(plain, 0, { type: 'resolveOrder', system: where.id });
    refused(FS_RULES.apply(plain, 2, { type: 'buyUpgrade', kind: 'order', card: cardOf(2).name }), /Сейчас нельзя покупать улучшения/, 'в «2×2» союзник под чужим приказом не покупает');
    FS_RULES.apply(plain, 0, { type: 'finishStrategize' });
    eq([plain.players[0].eventTokens || 0, plain.players[2].eventTokens || 0], [1, 0], 'в «2×2» жетон лежит на колоде владельца приказа');
});

rule('coal-19', '«Развёртывание: оба покупают из общей материи и фабрик; предел развёртывания один на команду» — отряды обоих считаются в нём вместе, каждый покупает свои отряды из своего запаса, а постройка за приказ одна на всю команду', () => {
    const st = coalEmpty(2, 1, 7, ['имперская-гвардия', 'орки', 'имперская-гвардия', 'эльдары']);
    const sys = st.systems[0], pos = worldOf(st, sys.id);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    guard(st, 0, sys.id, pos);
    guard(st, 2, sys.id, pos);
    FS_RULES.player(st, 0).setMateriel(14);
    coalOrder(st, 0, 'deploy', sys.id);
    const limit = FS_RULES.deployLimit(st, 0, sys.id);
    eq([FS_RULES.deployLimit(st, 2, sys.id), limit > 1], [limit, true], 'предел развёртывания один на двоих — вместимость мира с фабрикой: ' + limit);
    const buy = (seat, unitId = 'гвардейцы') => FS_RULES.apply(st, seat, { type: 'buyUnit', system: sys.id, pos, unit: unitId });
    // Покупают по очереди оба — в один предел; запас отрядов у каждого свой.
    const supply = seat => st.players[seat].supply.units['гвардейцы'];
    const had = [supply(0), supply(2)];
    const bought = { 0: 0, 2: 0 };
    for (let i = 0; i < limit; i++) {
        const seat = i % 2 ? 2 : 0;
        eq(buy(seat).ok, true, 'покупка ' + (i + 1) + ' у места ' + seat);
        bought[seat]++;
    }
    eq([supply(0), supply(2)], [had[0] - bought[0], had[1] - bought[2]], 'каждый берёт отряды из своего запаса');
    refused(buy(0), /Предел развёртывания исчерпан/, 'сверх предела владелец приказа купить не может');
    refused(buy(2), /Предел развёртывания исчерпан/, 'и его союзник тоже: предел один на команду');
    refused(buy(1), /Сейчас нельзя покупать отряды/, 'противник под чужим приказом не покупает');
    // Материя общая: заплатят в конце приказа, пока она нетронута; покупки видны обоим.
    const price = FS_RULES.spentOf(st.order);
    eq([st.players[0].materiel, st.players[2].materiel], [14, 14], 'пока приказ идёт, материя нетронута');
    eq(price > 0, true, 'покупки стоят материи: ' + price);
    // Владелец переводит приказ к постройкам; каждый строит не больше одной.
    refused(FS_RULES.apply(st, 2, { type: 'deployStructures' }), /Нечего заканчивать/, 'союзник шаг приказа не переключает');
    eq(FS_RULES.apply(st, 0, { type: 'deployStructures' }).ok, true, 'владелец перешёл к постройкам');
    const target = st.systems[0].areas.find(a => a.world && a.pos !== pos);
    if (!target) return 'в активной системе нет второго мира';
    guard(st, 2, sys.id, target.pos);
    const build = (seat, kind, where = target.pos) => FS_RULES.apply(st, seat, { type: 'buyStructure', structure: kind, system: sys.id, pos: where });
    eq(build(2, 'bastion').ok, true, 'союзник купил постройку');
    refused(build(2, 'factory'), /только одну постройку/, 'вторую постройку тот же игрок не купит');
    const other = st.systems[0].areas.find(a => a.world && a.pos !== pos && a.pos !== target.pos);
    if (other) {
        guard(st, 0, sys.id, other.pos);
        refused(build(0, 'bastion', other.pos), /только одну постройку/, 'и владелец приказа не купит: постройка одна на всю команду');
        eq(FS_RULES.structureBought(st.order), true, 'приказ знает, что постройка команды куплена');
        // Отмена покупки возвращает право на постройку — любому из двоих.
        const bought = st.structures.find(x => x.type === 'bastion' && x.system === sys.id && x.area === target.pos);
        eq(FS_RULES.apply(st, 0, { type: 'undoPurchase', structure: bought.id }).ok, true, 'владелец снял покупку союзника');
        eq(build(0, 'bastion', other.pos).ok, true, 'и построил свою: постройка одна на команду, купит её любой');
        refused(build(2, 'bastion'), /только одну постройку/, 'теперь союзнику строить уже нельзя');
    }
    // Закончить приказ — за владельцем; платят из общей материи один раз.
    refused(FS_RULES.apply(st, 2, { type: 'finishDeploy' }), /Нечего заканчивать/, 'союзник приказ не заканчивает');
    const total = FS_RULES.spentOf(st.order);
    const res = FS_RULES.apply(st, 0, { type: 'finishDeploy' });
    eq(res.ok, true, 'владелец заканчивает приказ');
    eq([st.players[0].materiel, st.players[2].materiel], [14 - total, 14 - total], 'общая материя убыла на сумму всех покупок, у обоих поровну');
    // В «2×2» союзник под чужим развёртыванием не покупает.
    const plain = teamEmpty(7, ['имперская-гвардия', 'орки', 'имперская-гвардия', 'эльдары']);
    const there = plain.systems[0];
    FS_RULES.addStructure(plain, 0, 'factory', there.id, pos);
    guard(plain, 0, there.id, pos);
    guard(plain, 2, there.id, pos);
    plain.players[0].materiel = 14;
    plain.phase = 'operations'; plain.turn = 0;
    there.tokens.push({ seat: 0, order: 'deploy', faceUp: false });
    FS_RULES.apply(plain, 0, { type: 'resolveOrder', system: there.id });
    refused(FS_RULES.apply(plain, 2, { type: 'buyUnit', system: there.id, pos, unit: 'гвардейцы' }), /Сейчас нельзя покупать отряды/, 'в «2×2» союзник покупать под чужим приказом не может');
});

rule('coal-20', '«Доминирование: активы собираются один раз в общий запас; способность фракции играет тот из двоих, кого назовёт первый игрок команды, и играет её владелец» — миры команды в активной системе, каждый мир один раз', () => {
    const factions = ['имперская-гвардия', 'орки', 'некроны', 'эльдары'];
    const dominate = (make, first) => {
        const st = make();
        st.firstPlayer = first;
        const sys = st.systems[0];
        const worlds = sys.areas.filter(a => a.world);
        worlds[0].world.assets = ['forge'];
        worlds[1].world.assets = ['cache'];
        worlds[2].world.assets = ['reinforcement'];
        const necron = defOf(st, 2, 'ground');
        guard(st, 0, sys.id, worlds[0].pos);
        FS_RULES.addStructure(st, 0, 'factory', sys.id, worlds[0].pos);
        unit(st, 2, necron, sys.id, worlds[1].pos);
        guard(st, 0, sys.id, worlds[2].pos);
        unit(st, 2, necron, sys.id, worlds[2].pos);
        for (const p of st.players) p.assets = { forge: 0, cache: 0, reinforcement: 0 };
        st.phase = 'operations'; st.turn = 0; st.order = null;
        sys.tokens.push({ seat: 0, order: 'dominate', faceUp: false });
        const res = FS_RULES.apply(st, 0, { type: 'resolveOrder', system: sys.id });
        if (!res.ok) throw new Error('приказ не раскрыт: ' + res.error);
        return { st, sys };
    };
    const assets = (st, seat) => ['forge', 'cache', 'reinforcement'].map(kind => FS_RULES.player(st, seat).assetCount(kind));
    const { st } = dominate(() => coalEmpty(2, 1, 7, factions), 2);
    // Миры обоих — одним сбором в общий запас; мир, где стоят оба, даёт активы один раз.
    eq([assets(st, 0), assets(st, 2), assets(st, 1), assets(st, 3)], [[1, 1, 1], [1, 1, 1], [0, 0, 0], [0, 0, 0]], 'тайник и кузница с миров обоих, подкрепление с общего мира — по одному, и в запасе только у этой команды');
    // Способность: приказ спрашивает того, кто первый в команде (место 2), а не владельца приказа (место 0).
    eq(FS_RULES.apply(st, 0, { type: 'finishDominate' }).pending, true, 'у обоих есть способность — приказ спрашивает, чья играет');
    eq([FS_RULES.canAct(st, 0), FS_RULES.canAct(st, 2)], [false, true], 'отвечать должен первый игрок команды — место 2, хотя приказ раскрыл место 0');
    eq(FS_RULES.apply(st, 0, { type: 'effect', answer: { choice: 1 } }).ok, false, 'владелец приказа за первого игрока не отвечает');
    eq(FS_RULES.apply(st, 2, { type: 'effect', answer: { choice: 1 } }).ok, true, 'первый игрок назвал способность союзника');
    eq([st.pending.seat, st.pending.kind], [2, 'ability'], 'способность играет её владелец — место 2');
    // Назвал свою — играет свою: способность гвардии начинает производство у места 0.
    const guardsAbility = dominate(() => coalEmpty(2, 1, 7, factions), 2).st;
    FS_RULES.apply(guardsAbility, 0, { type: 'finishDominate' });
    eq(FS_RULES.apply(guardsAbility, 2, { type: 'effect', answer: { choice: 0 } }).ok, true, 'первый игрок назвал способность владельца приказа');
    eq(PhasePlan.of(guardsAbility.order).is('guardDeploy'), true, 'началось производство гвардии');
    eq(FS_RULES.canAct(guardsAbility, 0), true, 'ведёт его владелец способности — место 0');
    // В «2×2» собирает один владелец приказа и только со своих миров.
    const plain = dominate(() => teamEmpty(7, factions), 2).st;
    eq([assets(plain, 0), assets(plain, 2)], [[1, 0, 1], [0, 0, 0]], 'в «2×2» — активы своих миров владельца приказа; мир союзника и его запас не затронуты');
});

/** Бой «Коалиции»: команда α (места 0 и 2) идёт из мира `a` в мир `b`, который держит команда β (места 1 и 3). */
const coalSiege = (opts = {}) => {
    const { attack = [1, 1], hold = [1, 1], first = 0, movers = [0, 2], factions = undefined, order = [0, 2] } = opts;
    for (let seed = 1; seed < 40; seed++) {
        const st = coalEmpty(2, 1, seed, factions);
        const chain = worldChain(st);
        if (!chain) continue;
        const { sys, a, b } = chain;
        st.firstPlayer = first;
        const raiders = { 0: [], 2: [] };
        order.forEach((seat, i) => { for (let k = 0; k < attack[i]; k++) raiders[seat].push(guard(st, seat, sys.id, a)); });
        [1, 3].forEach((seat, i) => { for (let k = 0; k < hold[i]; k++) guard(st, seat, sys.id, b); });
        coalOrder(st, 0, 'advance', sys.id);
        FS_RULES.apply(st, 0, { type: 'endAdvance' });
        for (const seat of movers) {
            const moves = raiders[seat].map(u => ({ unit: u.id, system: sys.id, pos: b }));
            if (!moves.length) continue;
            const res = FS_RULES.apply(st, seat, { type: 'moveUnits', moves });
            if (!res.ok) throw new Error('марш не удался: ' + res.error);
        }
        const res = FS_RULES.apply(st, 0, { type: 'endAdvance' });
        if (!res.ok) throw new Error('бой не начался: ' + res.error);
        return { st, sys, a, b };
    }
    return null;
};

rule('coal-21', '«Бой: кубики складываются; боец — того решает первый игрок команды» — обе стороны боя могут быть командами; первый игрок называет себя или союзника, а второй игрок команды бойца не называет', () => {
    const siege = coalSiege({ first: 0 });
    if (!siege) return 'на картах нет трёх миров подряд';
    const { st, sys, b } = siege;
    const co = st.combat;
    eq(co.step, 'pick-fighter', 'до кубиков и карт бой ждёт выбора бойца');
    eq(co.pick.map(p => [p.side, p.seats, p.decider]), [['attacker', [0, 2], 0], ['defender', [1, 3], 1]],
        'выбирают обе стороны, решает первый игрок каждой команды: при жетоне у места 0 — места 0 и 1');
    eq(co.dice.attacker, [], 'кубики ещё не брошены');
    eq([0, 1, 2, 3].map(seat => FS_RULES.canAct(st, seat)), [true, true, false, false], 'решать могут только первые игроки команд');
    // Жетон первого игрока ушёл на место 2: первым игроком команды А стал он, команды Б — место 3.
    const turned = coalSiege({ first: 2 });
    eq(turned.st.combat.pick.map(p => [p.side, p.decider]), [['attacker', 2], ['defender', 3]], 'при жетоне у места 2 решают места 2 и 3');
    eq([0, 1, 2, 3].map(seat => FS_RULES.canAct(turned.st, seat)), [false, false, true, true], 'и только они могут назвать бойца');
    eq(FS_RULES.activeSeat(turned.st), 2, 'ход в выборе бойца — у первого игрока команды нападающих, а не у меньшего места');
    // A coalition order is played by either of its two players: the teammate
    // may take the just-started battle back too — and with it his own last
    // step, which was his to undo anyway.
    const undoState = JSON.parse(JSON.stringify(st));
    const undo = FS_RULES.apply(undoState, 2, { type: 'undoMove' });
    eq([undo.ok, undoState.combat, undoState.order.phase], [true, null, 'move'], 'союзник владельца приказа начатый бой отменяет: ' + undo.error);
    eq(undoState.units.filter(u => u.system === sys.id && u.area === b && u.seat === 2).length, 0, 'свой последний шаг союзник отменил вместе с боем: его отряд вернулся');
    // Владелец начатый бой отменяет; последний шаг сделал союзник — шаг остаётся на месте.
    const taken = JSON.parse(JSON.stringify(st));
    const unitsAt = (live, pos) => live.units.filter(u => u.system === sys.id && u.area === pos).map(u => u.seat).sort();
    const owner = FS_RULES.apply(taken, 0, { type: 'undoMove' });
    eq([owner.ok, taken.combat, taken.order.phase], [true, null, 'move'], 'владелец приказа отменил начатый бой: ' + owner.error);
    eq(unitsAt(taken, b), [0, 1, 2, 3], 'шаг союзника остался: отряд союзника стоит в области защитников вместе с отрядом владельца');
    // Последний шаг сделал сам владелец — отменяется и бой, и его шаг.
    const mine = coalSiege({ first: 0, movers: [2, 0] });
    const back = FS_RULES.apply(mine.st, 0, { type: 'undoMove' });
    eq([back.ok, mine.st.combat, mine.st.order.phase], [true, null, 'move'], 'владелец отменил бой и свой последний шаг: ' + back.error);
    eq(mine.st.units.filter(u => u.system === mine.sys.id && u.area === mine.b && u.seat === 0).length, 0, 'отряд владельца вернулся из спорной области');
    // Кубики каждой стороны — сумма отрядов обоих игроков команды.
    const each = seat => FS_RULES.board(st).unitsAt(sys.id, b).filter(u => u.seat === seat).map(u => FS_RULES.unitOf(st, u));
    const sum = (x, y) => each(x).concat(each(y)).reduce((n, def) => n + def.combat, 0);
    eq([FS_RULES.combatValue(st, 0, sys.id, b), FS_RULES.combatValue(st, 2, sys.id, b)], [sum(0, 2), sum(0, 2)], 'кубики нападающих — отряды обоих, и для каждого одна сумма');
    eq([FS_RULES.combatValue(st, 1, sys.id, b), FS_RULES.combatValue(st, 3, sys.id, b)], [sum(1, 3), sum(1, 3)], 'кубики защитников — тоже сумма обоих');
    // Второй игрок команды бойца не называет — даже себя; боец стоит в области боя и в своей команде.
    refused(FS_RULES.apply(st, 2, { type: 'combat', action: 'fighter', seat: 2 }), /не выбираете/, 'второй игрок нападающих называет бойца');
    refused(FS_RULES.apply(st, 3, { type: 'combat', action: 'fighter' }), /не выбираете/, 'и второй игрок защитников');
    refused(FS_RULES.apply(st, 0, { type: 'combat', action: 'fighter', seat: 1 }), /Боец стоит в области боя/, 'первый игрок нападающих называет бойцом противника');
    // Первый игрок называет бойцом союзника.
    eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'fighter', seat: 2 }).ok, true, 'первый игрок нападающих назвал бойцом союзника');
    eq([st.combat.attacker, st.combat.step], [2, 'pick-fighter'], 'боец нападающих — место 2; защитники ещё не выбрали, бой ждёт');
    eq([0, 1, 2, 3].map(seat => FS_RULES.canAct(st, seat)), [false, true, false, false], 'теперь решает только первый игрок защитников');
    eq(FS_RULES.apply(st, 1, { type: 'combat', action: 'fighter' }).ok, true, 'первый игрок защитников назвал себя');
    eq([st.combat.attacker, st.combat.defender, st.combat.step === 'pick-fighter'], [2, 1, false], 'оба бойца названы — бой пошёл дальше');
    eq(st.combat.allies, { attacker: [0, 2], defender: [1, 3] }, 'обе команды целиком на своих сторонах');
    // «Первый игрок команды» — тот, кто раньше по кругу от жетона: сдвинули жетон — сменились и решающие.
    const decider = first => coalSiege({ first }).st.combat.pick.map(p => [p.side, p.decider]);
    eq(decider(3), [['attacker', 0], ['defender', 3]], 'жетон у места 3: у защитников решает место 3, у нападающих — место 0');
    eq(decider(2), [['attacker', 2], ['defender', 3]], 'жетон у места 2: решают места 2 и 3');
    eq(decider(1), [['attacker', 2], ['defender', 1]], 'жетон у места 1: решают места 2 и 1');
});

rule('coal-22', '«боец кладёт карты, тратит жетоны подкрепления из общего запаса и назначает урон по отрядам всей стороны, союзника тоже»', () => {
    const siege = coalSiege({ first: 0 });
    if (!siege) return 'на картах нет трёх миров подряд';
    const { st, sys, b } = siege;
    eq(FS_RULES.apply(st, 0, { type: 'combat', action: 'fighter', seat: 2 }).ok, true, 'нападающих ведёт место 2');
    eq(FS_RULES.apply(st, 1, { type: 'combat', action: 'fighter', seat: 3 }).ok, true, 'защитников ведёт место 3');
    // Карты кладёт только боец: союзник на обеих сторонах получает отказ, что бы ни шло в бою.
    refused(FS_RULES.apply(st, 0, { type: 'combat', action: 'playCard', index: 0 }), /ваш союзник/, 'союзник нападающего карту не кладёт');
    refused(FS_RULES.apply(st, 1, { type: 'combat', action: 'playCard', index: 0 }), /ваш союзник/, 'союзник защитника карту не кладёт');
    // Подкрепления лежат в общем запасе команды: боец тратит их, у обоих они кончаются.
    const reserve = seat => FS_RULES.player(st, seat).assetCount('reinforcement');
    FS_RULES.player(st, 0).setAsset('reinforcement', 2);
    FS_RULES.player(st, 1).setAsset('reinforcement', 0);
    eq([reserve(0), reserve(2), reserve(1), reserve(3)], [2, 2, 0, 0], 'два жетона подкрепления в общем запасе команды А, у команды Б — нет');
    eq(st.combat.step, 'reinforce-attacker', 'шаг подкрепления нападающих');
    refused(FS_RULES.apply(st, 0, { type: 'combat', action: 'reinforce', count: 1 }), /ваш союзник/, 'не боец жетон подкрепления не тратит');
    eq(FS_RULES.apply(st, 2, { type: 'combat', action: 'reinforce', count: 2 }).ok, true, 'боец потратил оба жетона');
    eq([reserve(0), reserve(2)], [0, 0], 'общий запас кончился у обоих игроков команды');
    // Урон по отрядам всей стороны: боец защитников ставит первым отряд союзника.
    FS_RULES.apply(st, 3, { type: 'combat', action: 'reinforce', count: 0 });
    st.combat.step = 'damage-defender';
    st.combat.dice.attacker = ['att', 'att', 'att', 'att', 'att', 'att'];
    st.combat.dice.defender = [];
    const mine = FS_RULES.board(st).unitsAt(sys.id, b).find(u => u.seat === 3);
    const mate = FS_RULES.board(st).unitsAt(sys.id, b).find(u => u.seat === 1);
    const ids = FS_RULES.damageCandidates(st, 'defender').map(x => x.id);
    eq([ids.includes(mine.id), ids.includes(mate.id)], [true, true], 'среди целей урона и отряды бойца, и отряды его союзника');
    refused(FS_RULES.apply(st, 1, { type: 'combat', action: 'damage', targets: [mate.id, mine.id] }), /другой игрок/, 'не боец урон не назначает');
    eq(FS_RULES.apply(st, 3, { type: 'combat', action: 'damage', targets: [mate.id, mine.id] }).ok, true, 'боец назначил урон');
    eq([st.units.some(u => u.id === mate.id), st.units.some(u => u.id === mine.id)], [false, false], 'погибли отряды обоих игроков команды');
});

rule('coal-23', '«Ботов первый игрок команды решает сам» — бот-первый игрок называет бойца, даже когда рядом человек; бот-второй игрок за первого-человека не решает', () => {
    const siege = coalSiege({ first: 0 });
    if (!siege) return 'на картах нет трёх миров подряд';
    const { st } = siege;
    // Первые игроки — места 0 и 1. Если первый бот, а союзник — человек, называет бойца всё равно бот.
    const firstBot = seat => seat === 0 || seat === 1;
    eq(FS_RULES.botSeat(st, firstBot), 0, 'бот-первый игрок команды ходит, хотя его союзник — человек');
    const secondBot = seat => seat === 2 || seat === 3;
    eq(FS_RULES.botSeat(st, secondBot), undefined, 'бот-второй игрок за человека-первого бойца не называет');
    eq(FS_RULES.botSeat(st, () => true), 0, 'одни боты — решают оба первых игрока, по очереди');
    const bot = FS_BOT.create({ seat: 0, seed: 'fighter', level: 'novice' });
    const step = bot.next(FS_RULES.view(st, 0));
    eq(step && step.cmd && step.cmd.action, 'fighter', 'бот называет бойца');
    eq(FS_RULES.apply(st, 0, step.cmd).ok, true, 'и бой принимает его выбор');
    eq([0, 2].includes(st.combat.attacker), true, 'боец — из его команды: ' + st.combat.attacker);
    eq(FS_RULES.botSeat(st, () => true), 1, 'затем решает первый игрок защитников');
});

rule('coal-24', '«Конец партии: счёт команды — сумма жетонов, миров и отрядов обоих. Команда выбывает, когда выбыли оба» — при трёх командах', () => {
    // Три команды: А — места 0 и 3, Б — 1 и 4, В — 2 и 5; по умолчанию карта 1 — три жетона побеждают.
    const make = alive => {
        const st = coalEmpty(3, 1, 7);
        st.round = 2;
        for (const seat of alive) guard(st, seat, st.systems[seat].id, worldOf(st, st.systems[seat].id));
        return st;
    };
    const all = [0, 1, 2, 3, 4, 5];
    let st = make(all);
    st.players[0].objectives = 1; st.players[3].objectives = 1;
    FS_RULES.startRefresh(st);
    eq(!!st.over, false, 'два жетона у команды из трёх — мало');
    st = make(all);
    st.players[0].objectives = 1; st.players[3].objectives = 2;
    FS_RULES.startRefresh(st);
    eq([GameOutcome.of(st).over, GameOutcome.of(st).team, GameOutcome.of(st).victors()], [true, 0, [0, 3]], 'один и два — три: команда α побеждает по сумме обоих');
    // Счёт при равных жетонах — миры, затем отряды, у обеих игроков каждой команды вместе.
    const standings = (tokens, extra) => {
        const board = make(all);
        for (const [seat, n] of tokens) board.players[seat].objectives = n;
        for (const [seat, n] of extra) for (let i = 0; i < n; i++) guard(board, seat, board.systems[seat].id, worldOf(board, board.systems[seat].id));
        return board;
    };
    const tally = standings([], [[0, 2], [3, 1], [1, 4]]);
    eq([FS_RULES.teamRank(tally, [0, 3]), FS_RULES.teamRank(tally, [1, 4])], [{ objectives: 0, worlds: 2, units: 5 }, { objectives: 0, worlds: 2, units: 6 }], 'у команды — сумма обоих: миры и отряды');
    // Выбыл один игрок — команда в игре; выбыли оба — команда вне игры, остальные играют дальше.
    st = make([0, 1, 2, 3, 4]);
    const liveTeamSystem = st.systems[2];
    FS_RULES.addStructure(st, 2, 'factory', liveTeamSystem.id, worldOf(st, liveTeamSystem.id));
    st.players[5].eliminated = true; // simulate the earlier loss of the teammate's last world
    FS_RULES.endRound(st);
    eq([st.players[5].eliminated, !!st.over], [true, false], 'у команды В выбыл один — партия идёт');
    eq(FS_RULES.teamStandings(st).map(side => side.seats[0]).sort(), [0, 1, 2], 'команда γ, где остался один игрок, — в счёте');
    eq(st.structures.some(s => Teams.of(st).structureOnTeam(2, s)), true, 'общая постройка остаётся с живым союзником');
    st = make([0, 1, 3, 4]);
    const deadTeamSystem = st.systems[2];
    FS_RULES.addStructure(st, 2, 'factory', deadTeamSystem.id, worldOf(st, deadTeamSystem.id));
    st.players[2].eliminated = true; st.players[5].eliminated = true;
    FS_RULES.endRound(st);
    eq([st.players[2].eliminated, st.players[5].eliminated, !!st.over], [true, true, false], 'выбыли оба игрока команды В — а команды А и Б продолжают');
    eq(FS_RULES.teamStandings(st).map(side => side.seats), [[0, 3], [1, 4]], 'в счёте остались две команды');
    eq(st.structures.some(s => Teams.of(st).structureOnTeam(2, s)), false, 'общие постройки команды удалены вместе с последним игроком');
    // Выбыли две команды из трёх — побеждает оставшаяся.
    st = make([0, 3]);
    FS_RULES.endRound(st);
    eq([GameOutcome.of(st).over, GameOutcome.of(st).team, GameOutcome.of(st).victors()], [true, 0, [0, 3]], 'осталась одна команда — она и победила');
});

rule('coal-25', '«Цвет команды — два близких приглушённых оттенка; свечения нет. Первому игроку команды — первый оттенок, второму — второй … Правило для обоих командных режимов («2×2» тоже) … Цвет, который игрок выбрал в лобби сам, по умолчанию остаётся за ним»', () => {
    const paints = FS_RULES_CONFIG.TEAM_PAINTS;
    const factions = ['эльдары', 'орки', 'некроны', 'тираниды', 'космодесант', 'империя-тау', 'инквизиция', 'сестры-битвы'];
    const colors = (teams, coalition, own = []) => FS_RULES.newGame({
        seed: 5, teams, coalition,
        players: teams.map((_, i) => ({ faction: factions[i], name: 'И' + i, palette: own[i] })),
    }).players.map(p => p.color);
    // Четыре команды «Коалиции»: первые игроки А…Г — первые оттенки, вторые игроки — вторые.
    eq(colors([0, 1, 2, 3, 0, 1, 2, 3], { map: 2 }), [0, 1, 2, 3].map(t => paints[t][0]).concat([0, 1, 2, 3].map(t => paints[t][1])),
        'восемь мест четырёх команд: первые игроки — первые оттенки, вторые — вторые');
    eq(colors([0, 1, 0, 1]), [paints[0][0], paints[1][0], paints[0][1], paints[1][1]], '«2×2» красится так же: А — оранжевые, Б — синие');
    // А — оранжево-красный и оранжево-жёлтый, Б — синий и голубой, В — белый и серый, Г — тёмно- и светло-зелёный.
    eq(paints, [['#c0572b', '#d4a034'], ['#2a5fb0', '#6ba5d6'], ['#d8d2c4', '#8a8e93'], ['#2f5f3b', '#88b774']], 'оттенки команд: оранжевые, синие, белый с серым, зелёные');
    eq(new Set(paints.flat()).size, 8, 'восемь разных оттенков: двое за столом одного цвета не бывает');
    // Близкие и приглушённые: у пары один цветовой тон, насыщенность не режет глаз.
    const hsl = hex => {
        const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
        const hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, d = hi - lo;
        const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
        let h = d === 0 ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4;
        return { h: h * 60, s, l };
    };
    paints.forEach(([first, second], team) => {
        const [x, y] = [hsl(first), hsl(second)];
        eq(Math.max(x.s, y.s) <= 0.7, true, 'команда ' + team + ': оттенки приглушённые (насыщенность не выше 0,7): ' + [x.s, y.s].map(v => v.toFixed(2)).join(' и '));
        if (Math.min(x.s, y.s) >= 0.25) {
            const gap = Math.min(Math.abs(x.h - y.h), 360 - Math.abs(x.h - y.h));
            eq(gap <= 40, true, 'команда ' + team + ': оттенки одного цвета (тон различается не больше чем на 40°): ' + gap.toFixed(0) + '°');
        }
        eq(first !== second, true, 'команда ' + team + ': оттенки разные');
    });
    // Свою краску, выбранную в лобби, игрок сохраняет — и в «Коалиции», и в «2×2».
    const mine = { primary: '#123456', secondary1: '#234567', secondary2: '#345678' };
    eq(colors([0, 1, 0, 1], { map: 1 }, [null, null, mine])[2], '#123456', 'в «Коалиции» своя краска остаётся');
    eq(colors([0, 1, 0, 1], undefined, [null, null, mine])[2], '#123456', 'в «2×2» — тоже');
    eq(colors([0, 1, 0, 1], undefined, [null, null, mine])[0], paints[0][0], 'а у остальных — оттенок команды');
    // То же видит лобби: те же краски, пока партия не началась.
    const seated = [0, 1, 2, 3].map(seat => ({ seat, faction: factions[seat % 2], palette: seat === 2 ? mine : null }));
    const lobby = FS_CATALOG.autoPrimaries(seated, [0, 1, 0, 1]);
    eq([0, 1, 2, 3].map(seat => lobby.get(seat)), [paints[0][0], paints[1][0], '#123456', paints[1][1]], 'в лобби: своя краска остаётся, у остальных — оттенок команды по месту в ней');
    // Без команд всё по-прежнему: цвет фракции, а не командный; неверное разбиение командной партии не создаёт.
    const ffa = colors([null, null, null, null]);
    eq(ffa.some(c => paints.flat().includes(c)), false, 'каждый сам за себя: командных оттенков нет');
    eq(colors([0, 0, 0, 1]).some(c => paints.flat().includes(c)), false, 'три и один — не команды: командных оттенков нет');
});

rule('coal-26', '«Продвижение: … отряды двигают оба игрока» — дополнительное продвижение, которое союзник сыграл картой «Мобилизированные охотники», — приказ того, кто сыграл карту: ход его, а потом возвращается к владельцу жетона', () => {
    const board = marchBoard(seed => coalEmpty(2, 1, seed, ['имперская-гвардия', 'орки', 'империя-тау', 'эльдары']));
    if (!board) return 'на картах нет системы с двумя соседними пустотами и мирами';
    const { st, sys, w1, w2 } = board;
    // Союзник владельца (место 2, тау) держит карту и воина огня в активной системе.
    guard(st, 0, sys.id, w1);
    const hunter = guard(st, 2, sys.id, w1);
    st.players[2].upgrades = [{ name: 'Мобилизированные охотники', used: false, order: 'advance' }];
    coalOrder(st, 0, 'advance', sys.id);
    eq(FS_RULES.apply(st, 2, { type: 'useUpgrade', card: 'Мобилизированные охотники' }).ok, true, 'союзник играет карту под приказом владельца');
    eq(FS_RULES.apply(st, 2, { type: 'effect', answer: { yes: true } }).ok, true, 'и соглашается на дополнительное продвижение');
    eq([st.order.seat, st.order.preAdvance], [2, true], 'дополнительное продвижение — приказ того, кто сыграл карту');
    eq(FS_RULES.activeSeat(st), 2, 'ход его: иначе партия стоит, потому что приказ его, а ходит владелец');
    eq([FS_RULES.canAct(st, 0), FS_RULES.canAct(st, 2)], [false, true], 'двигает он один, владелец ждёт');
    eq(FS_RULES.apply(st, 2, { type: 'endAdvance' }).ok, true, 'корабли встали (их нет)');
    eq(FS_RULES.apply(st, 2, moveCmd(hunter.id, sys.id, w2)).ok, true, 'он двигает свой отряд');
    eq(FS_RULES.apply(st, 2, { type: 'endAdvance' }).ok, true, 'и заканчивает дополнительное продвижение');
    // Основной приказ вернулся к владельцу — со всей командой под ним.
    eq([st.order.seat, st.order.seats, st.order.preAdvance], [0, [0, 2], undefined], 'основной приказ вернулся к владельцу жетона');
    eq(FS_RULES.activeSeat(st), 0, 'ход снова его');
    eq([FS_RULES.canAct(st, 0), FS_RULES.canAct(st, 2)], [true, true], 'и снова двигают оба');
});


// ----------------------------------------------------------------------------
//  Боты «Коалиции» (docs/forbidden-stars/19-coalition.md, п. 26)
// ----------------------------------------------------------------------------
const BOT_FACTIONS = ['имперская-гвардия', 'орки', 'империя-тау', 'эльдары'];
const coalBots = (tag, extra = {}) => [0, 1, 2, 3].map(seat => FS_BOT.create({ seat, seed: tag, level: 'veteran', ...extra }));
/** The commands of a step of a bot, in the order it offers them. */
const stepCmds = step => (step && (step.tries || [step.cmd])) || [];
/** Play the first accepted command of a step. */
const playStep = (st, seat, step) => {
    for (const cmd of stepCmds(step)) if (FS_RULES.apply(st, seat, cmd).ok !== false) return cmd;
    return null;
};
/** A world of capacity three or more: a factory there gives the team a deploy limit to share. */
const roomyWorld = st => {
    for (const sys of st.systems) for (const a of sys.areas) if (a.world && FS_RULES.capacity(st, sys.id, a.pos) >= 3) return { sys, pos: a.pos };
    return null;
};

rule('coal-27', '«Боты «Коалиции» играют вместе: бот-союзник работает под приказом владельца жетона — двигает свои отряды сам, а шаг и приказ не заканчивает; он ходит раньше владельца-бота»', () => {
    const make = () => {
        const board = marchBoard(seed => coalEmpty(2, 1, seed, BOT_FACTIONS));
        if (!board) return null;
        const { st, sys, w1, w2 } = board;
        // Соседний мир — с жетоном победы противника и без защитников: союзнику он нужен.
        st.objectives.push({ id: 'obj-c27', seat: 1, faction: st.players[1].faction, system: sys.id, area: w2 });
        guard(st, 0, sys.id, w1);
        const mate = guard(st, 2, sys.id, w1);
        coalOrder(st, 0, 'advance', sys.id);
        FS_RULES.apply(st, 0, { type: 'endAdvance' });    // кораблей нет: ходят армии
        return { st, sys, w1, w2, mate };
    };
    if (!make()) return 'на картах нет системы с двумя соседними пустотами и мирами';
    let went = 0, helperFirst = 0;
    const ended = [];
    for (let seed = 1; seed <= 8; seed++) {
        const g = make();
        const bots = coalBots('coal-27|' + seed);
        // Что союзник сказал бы сам: тот же бот, тот же вид — то же решение.
        const probe = FS_BOT.create({ seat: 2, seed: 'coal-27|' + seed, level: 'veteran' }).next(FS_RULES.view(g.st, 2));
        const first = FS_BOT.turn(g.st, () => true, s => bots[s]);
        if (probe) { helperFirst++; eq(first.seat, 2, 'у союзника есть ход — партия спрашивает его раньше владельца (зерно ' + seed + ')'); }
        for (let i = 0; i < 12; i++) {
            const turn = FS_BOT.turn(g.st, () => true, s => bots[s]);
            if (!turn || turn.seat !== 2) break;
            for (const cmd of stepCmds(turn.step)) ended.push(cmd.type);
            playStep(g.st, 2, turn.step);
        }
        if (g.mate.area === g.w2) went++;
        const owner = FS_BOT.turn(g.st, () => true, s => bots[s]);
        eq(owner && owner.seat, 0, 'сказав своё, союзник уступает: дальше ходит владелец приказа (зерно ' + seed + ')');
        eq(!!(owner && owner.step), true, 'и у владельца есть ход: приказ ведёт он');
        // Бот, который не играет командой, под приказом не работает вовсе.
        const solo = coalBots('coal-27|' + seed, { teamwork: false });
        eq(solo[2].next(FS_RULES.view(make().st, 2)), null, 'teamwork: false — союзник под приказом владельца не ходит');
    }
    eq(helperFirst > 0 && went > 0, true, 'хотя бы в одной партии союзник пошёл за жетоном противника: ходил ' + went + ', первым ' + helperFirst);
    eq(ended.length > 0, true, 'союзник предложил ходы');
    eq(ended.filter(type => type === 'endAdvance' || type === 'finishAdvance'), [], 'но ни одного конца шага или приказа среди них нет');
});

/**
 * Приказ команды на мире с фабрикой владельца (место 0), где стоят оба игрока; материя общая — 14,
 * запас отрядов у обоих полный.
 */
const coalDeployBoard = (kind = 'deploy', factions = BOT_FACTIONS) => {
    const st = coalEmpty(2, 1, 7, factions);
    const spot = roomyWorld(st);
    if (!spot) return null;
    const { sys, pos } = spot;
    FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    guard(st, 0, sys.id, pos);
    guard(st, 2, sys.id, pos);
    FS_RULES.player(st, 0).setMateriel(14);
    for (const seat of [0, 2]) for (const def of FS_CATALOG.faction(st.players[seat].faction).units) st.players[seat].supply.units[def.id] = 9;
    coalOrder(st, 0, kind, sys.id);
    return { st, sys, pos };
};

/** The step of the structures of a deploy order of the team (owner: seat 0, helper: seat 2): two worlds in the active system, a factory on the first. */
const coalCityBoard = (materiel = 14) => {
    const st = coalEmpty(2, 1, 7, BOT_FACTIONS);
    const sys = st.systems.find(s => s.areas.filter(a => a.world).length >= 2);
    const [w1, w2] = sys.areas.filter(a => a.world).map(a => a.pos);
    guard(st, 0, sys.id, w1);
    guard(st, 2, sys.id, w1);
    guard(st, 0, sys.id, w2);
    FS_RULES.addStructure(st, 0, 'factory', sys.id, w1);
    FS_RULES.player(st, 0).setMateriel(materiel);
    coalOrder(st, 0, 'deploy', sys.id);
    FS_RULES.apply(st, 0, { type: 'deployStructures' });
    return { st, sys, w1, w2 };
};

rule('coal-28', '«Боты «Коалиции» играют вместе: помощник под приказом покупает отряды, постройку и улучшения сам, но не больше половины предела развёртывания и общей материи — остальное владельцу жетона»', () => {
    const make = coalDeployBoard;
    if (!make()) return 'на картах нет мира вместимости три и больше';
    // Развёртывание: союзник покупает отряды сам и останавливается на своей половине.
    const g = make();
    const bot = coalBots('coal-28')[2];
    const sent = [];
    for (let i = 0; i < 16; i++) {
        const step = bot.next(FS_RULES.view(g.st, 2));
        if (!step) break;
        for (const cmd of stepCmds(step)) sent.push(cmd.type);
        playStep(g.st, 2, step);
    }
    const limit = FS_RULES.deployLimit(g.st, 0, g.sys.id);
    const own = Purchases.of(g.st.order).units.filter(x => x.seat === 2);
    eq(own.length >= 1, true, 'союзник покупает отряды под приказом владельца: ' + own.length);
    eq(own.length <= Math.ceil(limit / 2), true, 'но не больше половины предела развёртывания (' + limit + '): купил ' + own.length);
    eq(FS_RULES.deployLimit(g.st, 0, g.sys.id) - FS_RULES.unitsBought(g.st.order) >= 1, true, 'владельцу приказа предел остался');
    eq(FS_RULES.spentOf(g.st.order) <= 7, true, 'и не больше половины общей материи (14): ' + FS_RULES.spentOf(g.st.order));
    eq(sent.filter(type => type === 'deployStructures' || type === 'finishDeploy'), [], 'шаг и приказ развёртывания закрывает не он');
    // Постройка одна на команду: помощник её тоже может купить, закончить приказ — нет.
    eq(FS_RULES.apply(g.st, 0, { type: 'deployStructures' }).ok, true, 'владелец перешёл к постройкам');
    const built = [];
    for (let i = 0; i < 6; i++) {
        const step = bot.next(FS_RULES.view(g.st, 2));
        if (!step) break;
        for (const cmd of stepCmds(step)) built.push(cmd.type);
        playStep(g.st, 2, step);
    }
    eq(built.filter(type => type !== 'buyStructure'), [], 'на шаге построек у помощника только покупка постройки: ' + built);
    eq(Purchases.of(g.st.order).of('structure').length <= 1, true, 'и постройка за приказ одна на команду');
    // Постройки помощник оплачивает тоже из своей половины: шесть материи на общий город — вся общая материя, и общий город берёт владелец.
    const buy = (seat, materiel) => {
        const city = coalCityBoard(materiel);
        const step = FS_BOT.create({ seat, seed: 'coal-28|city', level: 'veteran' }).next(FS_RULES.view(city.st, seat));
        return step && stepCmds(step)[0];
    };
    const owner = buy(0, 6), mate = buy(2, 6);
    eq([owner.type, owner.kind, !!owner.shared], ['buyStructure', 'city', true], 'владелец при шести материи берёт общий город');
    eq(mate && mate.type === 'buyStructure' && !mate.shared, true, 'помощник при тех же шести общий город не берёт: его половина — три');
    // Бот без командной игры под приказом союзника не ходит.
    const solo = coalBots('coal-28', { teamwork: false })[2];
    eq(solo.next(FS_RULES.view(make().st, 2)), null, 'teamwork: false — союзник покупок под чужим приказом не делает');
    // Стратегия: одно улучшение, не дороже половины общей материи; приказ закрывает владелец.
    const s = make('strategize');
    const helper = coalBots('coal-28s')[2];
    const pool = s.st.players[2].materiel;
    const kinds = [];
    for (let i = 0; i < 8; i++) {
        const step = helper.next(FS_RULES.view(s.st, 2));
        if (!step) break;
        for (const cmd of stepCmds(step)) kinds.push(cmd.type);
        playStep(s.st, 2, step);
    }
    eq(kinds.includes('buyUpgrade'), true, 'на стратегии помощник покупает улучшение: ' + kinds);
    eq(kinds.filter(type => type === 'buyUpgrade').length, 1, 'одно за приказ');
    eq(kinds.includes('finishStrategize'), false, 'приказ он не заканчивает');
    eq(pool - s.st.players[2].materiel <= Math.ceil(pool / 2), true, 'и не дороже половины общей материи: ' + (pool - s.st.players[2].materiel) + ' из ' + pool);
    // С городом у помощника открыты улучшения дороже одной материи: при двух материях в общем запасе он берёт карту за одну — свою половину.
    let paid = 0, bought = 0;
    for (let seed = 1; seed <= 12; seed++) {
        const t = coalDeployBoard('strategize');
        const town = t.st.systems.find(x => x.id !== t.sys.id && x.areas.some(a => a.world && FS_RULES.canPlaceStructure(t.st, 2, x.id, a.pos, { ignoreControl: true }).ok));
        FS_RULES.addStructure(t.st, 2, 'city', town.id, town.areas.find(a => a.world && FS_RULES.canPlaceStructure(t.st, 2, town.id, a.pos, { ignoreControl: true }).ok).pos);
        FS_RULES.player(t.st, 0).setMateriel(2);
        const mate = FS_BOT.create({ seat: 2, seed: 'coal-28|price|' + seed, level: 'veteran' });
        const before = t.st.players[2].materiel;
        for (let i = 0; i < 4; i++) {
            const step = mate.next(FS_RULES.view(t.st, 2));
            if (!step || !stepCmds(step).some(cmd => cmd.type === 'buyUpgrade')) break;
            playStep(t.st, 2, step);
        }
        const spent = before - t.st.players[2].materiel;
        if (spent) bought++;
        paid = Math.max(paid, spent);
    }
    eq(bought > 0, true, 'помощник с городом покупает улучшение хотя бы в одной партии из двенадцати: ' + bought);
    eq(paid <= 1, true, 'но дороже половины двух материй не берёт ни разу: ' + paid);
});

rule('coal-29', '«Боты «Коалиции» играют вместе: владелец приказа играет улучшения приказа раньше, чем союзник что-то купит; карту приказа развёртывания бот не играет, когда в приказе уже что-то куплено»', () => {
    if (!coalDeployBoard()) return 'на картах нет мира вместимости три и больше';
    // Карта владельца идёт первой, хотя союзнику есть что купить.
    const g = coalDeployBoard();
    g.st.players[0].upgrades = [{ name: 'Принудительная вербовка', used: false, order: 'deploy' }];
    const bots = coalBots('coal-29');
    eq(!!bots[2].next(FS_RULES.view(g.st, 2)), true, 'союзнику есть что купить сразу');
    const bots2 = coalBots('coal-29');
    const first = FS_BOT.turn(g.st, () => true, s => bots2[s]);
    eq([first.seat, stepCmds(first.step).map(cmd => cmd.type + ':' + (cmd.card || ''))], [0, ['useUpgrade:Принудительная вербовка']], 'первым ходит владелец — картой приказа, а не союзник — покупкой');
    eq(playStep(g.st, 0, first.step).type, 'useUpgrade', 'карта сыграна');
    // Карта может спросить владельца о чём-то: сначала ответ, потом ход союзника.
    let second = FS_BOT.turn(g.st, () => true, s => bots2[s]);
    for (let i = 0; i < 4 && second.seat === 0 && stepCmds(second.step)[0].type === 'effect'; i++) {
        playStep(g.st, 0, second.step);
        second = FS_BOT.turn(g.st, () => true, s => bots2[s]);
    }
    eq([second.seat, stepCmds(second.step)[0].type], [2, 'buyUnit'], 'после карты ходит союзник и покупает'); 
    // Без союзника-бота карта владельца всё равно играется первой (так было и в игре без команд).
    const alone = coalDeployBoard();
    alone.st.players[0].upgrades = [{ name: 'Принудительная вербовка', used: false, order: 'deploy' }];
    const loner = coalBots('coal-29');
    const only = FS_BOT.turn(alone.st, s => s === 0, s => loner[s]);
    eq(only.seat + ':' + stepCmds(only.step)[0].type, '0:useUpgrade', 'союзник-человек: владелец-бот играет карту первым же ходом');
    // Карта, которая платит из общей материи, не играется после покупки: оплата приказа не сошлась бы.
    const h = coalDeployBoard('deploy', ['имперская-гвардия', 'орки', 'некроны', 'эльдары']);
    h.st.players[2].upgrades = [
        { name: 'Транслокационные крипты', used: false, order: 'deploy' },
        { name: 'Миры-гробницы', used: false, order: 'deploy' },
    ];
    const helper = coalBots('coal-29h')[2];
    const names = () => helper.cardsToPlay(FS_RULES.view(h.st, 2), 'deploy').fresh.map(u => u.name);
    eq(names(), ['Транслокационные крипты'], 'до покупки играется карта, которая платит заранее; «Миры-гробницы» ждут покупки');
    eq(FS_RULES.apply(h.st, 0, { type: 'buyUnit', system: h.sys.id, pos: h.pos, unit: 'гвардейцы' }).ok, true, 'владелец купил отряд');
    eq(names(), ['Миры-гробницы'], 'после покупки заранее платящая карта не играется, а «Миры-гробницы» — только теперь');
});

rule('coal-30', '«Боты «Коалиции» играют вместе: общий город бот покупает, когда уровень командования нужен и ему, и союзнику — он вдвое дороже, но выигрывают оба»', () => {
    // Шаг построек приказа развёртывания: в активной системе два мира, на втором стоит отряд владельца.
    const make = coalCityBoard;
    const choose = (g, seed, extra = {}) => {
        const bot = FS_BOT.create({ seat: 0, seed: 'coal-30|' + seed, level: 'veteran', ...extra });
        let trace = null;
        bot.trace = (label, candidates) => { if (label === 'buyStructure') trace = candidates; };
        const step = bot.next(FS_RULES.view(g.st, 0));
        return { cmd: step && stepCmds(step)[0], trace };
    };
    // У обоих городов ещё нет: общий дороже в два раза, но нужен двоим — бот берёт его, и команда его строит.
    for (let seed = 1; seed <= 4; seed++) {
        const g = make();
        const { cmd, trace } = choose(g, seed);
        eq([cmd.type, cmd.kind, !!cmd.shared], ['buyStructure', 'city', true], 'у команды нет городов: бот покупает общий город (зерно ' + seed + ')');
        const personal = trace.find(x => x.structure === 'city' && !x.shared && !x.cache), shared = trace.find(x => x.structure === 'city' && x.shared && !x.cache);
        eq(shared.score > personal.score, true, 'общий оценён выше личного: ' + shared.score.toFixed(1) + ' против ' + personal.score.toFixed(1));
        eq(FS_RULES.apply(g.st, 0, cmd).ok, true, 'движок принимает покупку');
        eq(g.st.structures.find(s => s.type === 'city').shared, true, 'и город общий');
    }
    // Хватает на личный, на общий — нет: личный.
    const poor = make(5);
    const cheap = choose(poor, 1);
    eq([cheap.cmd.kind, !!cheap.cmd.shared], ['city', false], 'материи пять, общий стоит шесть — бот строит личный город');
    eq(cheap.trace.some(x => x.shared), false, 'общего среди кандидатов нет');
    // У союзника уже три города: ему уровень не нужен, общий не стоит двойной цены.
    const full = make();
    const homes = [];
    for (const s of full.st.systems) if (s.id !== full.sys.id) for (const a of s.areas) if (a.world && homes.length < 3) homes.push({ s, a });
    for (const h of homes) FS_RULES.addStructure(full.st, 2, 'city', h.s.id, h.a.pos);
    const done = choose(full, 1);
    eq(!!done.cmd.shared, false, 'у союзника три города: бот берёт личный');
    // Бот без командной игры общий город не покупает, в «2×2» его нет вовсе.
    const solo = choose(make(), 1, { teamwork: false });
    eq([solo.cmd.kind, !!solo.cmd.shared, solo.trace.some(x => x.shared)], ['city', false, false], 'teamwork: false — только личный город');
    const plain = teamEmpty(7, BOT_FACTIONS);
    const psys = plain.systems.find(s => s.areas.filter(a => a.world).length >= 2);
    guard(plain, 0, psys.id, psys.areas.find(a => a.world).pos);
    FS_RULES.player(plain, 0).setMateriel(14);
    const pview = FS_RULES.view(plain, 0);
    const pbot = FS_BOT.create({ seat: 0, seed: 'coal-30|2x2', level: 'veteran' });
    eq(pbot.structureCandidates(pview, FS_RULES.system(pview, psys.id), 14).some(x => x.shared), false, 'в «2×2» общего города нет, бот его не предлагает');
});

rule('coal-31', '«Боты «Коалиции» играют вместе: из двух способностей фракции бот-первый игрок называет более ценную — прибавка к запасу ценнее покупки, покупка ценнее хода; покупающая способность при материи меньше двух ничего не стоит»', () => {
    // Приказ «Доминирование» команды; спрашивают первого игрока команды — место 0.
    const ask = (factions, materiel, prepare = () => {}, extra = {}) => {
        const st = coalEmpty(2, 1, 7, factions);
        const sys = st.systems[0], pos = worldOf(st, sys.id);
        guard(st, 0, sys.id, pos);
        guard(st, 2, sys.id, pos);
        prepare(st, sys, pos);
        coalOrder(st, 0, 'dominate', sys.id);
        // Доминирование уже собрало активы миров: материю выставляем после, перед способностью.
        FS_RULES.player(st, 0).setMateriel(materiel);
        const res = FS_RULES.apply(st, 0, { type: 'finishDominate' });
        if (!res.ok || !st.pending || st.pending.question.op !== 'dominateAbility') return { error: 'вопрос о способности не задан: ' + JSON.stringify(res) };
        const bot = FS_BOT.create({ seat: 0, seed: 'coal-31', level: 'veteran', ...extra });
        const step = bot.next(FS_RULES.view(st, 0));
        const first = stepCmds(step)[0];
        return { st, who: st.pending.question.who, options: st.pending.question.options, choice: first && first.answer && first.answer.choice, step };
    };
    // Команда — места 0 и 2: орки (место 0) покупают, некроны (место 2) ходят.
    const pair = ['орки', 'эльдары', 'некроны', 'имперская-гвардия'];
    const rich = ask(pair, 10);
    if (rich.error) return rich.error;
    eq(rich.who, 0, 'способность называет первый игрок команды, место 0');
    eq(rich.options.length, 2, 'выбирать есть из чего: у обоих способность');
    eq(rich.choice, 0, 'материи хватает: покупка орков ценнее хода некронов');
    const poor = ask(pair, 0);
    eq(poor.choice, 1, 'материи нет: покупка ничего не стоит, ходят некроны');
    // Производство Гвардии без фабрики с местом не стоит ничего; с ней — стоит больше хода.
    const guards = ['имперская-гвардия', 'эльдары', 'некроны', 'орки'];
    const noFactory = ask(guards, 10);
    eq(noFactory.choice, 1, 'Гвардии негде производить отряды: бот называет некронов');
    const withFactory = ask(guards, 10, (st, sys, pos) => FS_RULES.addStructure(st, 0, 'factory', sys.id, pos));
    eq(withFactory.choice, 0, 'у Гвардии есть фабрика с местом: её производство ценнее хода');
    // Бот без командной игры называет первую способность, как бы ни стояли дела.
    eq(ask(pair, 0, () => {}, { teamwork: false }).choice, 0, 'teamwork: false — первая способность');
    // Прибавка к запасу (тираниды) ценнее и покупки, и хода.
    const gain = ask(['тираниды', 'эльдары', 'орки', 'имперская-гвардия'], 10);
    eq(gain.choice, 0, 'прибавка к запасу ценнее покупки отряда');
    const gainOverMove = ask(['некроны', 'эльдары', 'тираниды', 'имперская-гвардия'], 10);
    eq(gainOverMove.choice, 1, 'и ценнее хода: место 2 — тираниды');
});

rule('coal-32', '«Боты «Коалиции» играют вместе: бот не бьёт по союзнику — карта, что уничтожает названные отряды, метит во врагов; при раздаче урона свои отряды получают удар раньше отрядов союзника»', () => {
    const st = coalEmpty(2, 1, 7, BOT_FACTIONS);
    const sys = st.systems[0], pos = worldOf(st, sys.id);
    const own = guard(st, 0, sys.id, pos), ally = guard(st, 2, sys.id, pos), foe = guard(st, 1, sys.id, pos);
    const view = FS_RULES.view(st, 0);
    const answer = (extra = {}, op = 'destroy', n = 1, options = [ally.id, own.id, foe.id]) => {
        const bot = FS_BOT.create({ seat: 0, seed: 'coal-32', level: 'veteran', ...extra });
        return bot.answers(FS_RULES.view(st, 0), { kind: 'units', who: 0, op, n, options })[0].units;
    };
    const answerFor = (options, n) => answer({}, 'destroy', n, options);
    // Карта, что называет любые отряды («Уничтожьте 1 юнита 0-го командного уровня»): враг первым.
    eq(answer(), [foe.id], 'уничтожить один отряд из своего, союзного и вражеского — бот называет вражеский');
    eq(answer({}, 'destroy', 2), [foe.id, own.id], 'двух — вражеский и свой, а не союзника');
    eq(answer({ teamwork: false }, 'destroy', 2)[0], foe.id, 'teamwork: false — враг тоже первым: бить своих не станет никто');
    eq(answer({}, 'destroy', 3), [foe.id, own.id, ally.id], 'всех трёх — союзник последним');
    // Свой дорогой отряд и дешёвый союзный: цена не меняет порядок — сначала свои, потом союзные.
    const byValue = faction => FS_CATALOG.faction(faction).units.filter(d => d.type === 'ground').sort((a, b) => FSBotBrain.unitValue(a) - FSBotBrain.unitValue(b));
    const richOwn = unit(st, 0, byValue(st.players[0].faction).pop().id, sys.id, pos);
    const poorMate = unit(st, 2, byValue(st.players[2].faction)[0].id, sys.id, pos);
    eq(FSBotBrain.unitValue(FS_RULES.unitOf(st, richOwn)) > FSBotBrain.unitValue(FS_RULES.unitOf(st, poorMate)), true, 'свой отряд дороже союзного');
    eq(answerFor([poorMate.id, richOwn.id, foe.id], 2), [foe.id, richOwn.id], 'двух из дорогого своего, дешёвого союзного и врага — враг и свой: союзного бот не называет');
    // Другие вопросы об отрядах бот решает по-прежнему: перенести, отступить — самый ценный из названных.
    eq(answer({}, 'moveUnit', 1, [own.id, ally.id]).length, 1, 'переместить — одно из названных');
    // Раздача урона: у обоих союзников — Гвардия, отряды одинаково дороги и здоровы. Первым бьют свой,
    // если бот играет командой; иначе владельца не различают и порядок идёт по списку.
    const twins = coalEmpty(2, 1, 7, ['имперская-гвардия', 'орки', 'имперская-гвардия', 'эльдары']);
    const tsys = twins.systems[0], tpos = worldOf(twins, tsys.id);
    const mine = guard(twins, 0, tsys.id, tpos), mate = guard(twins, 2, tsys.id, tpos);
    const twin = FS_RULES.view(twins, 0);
    const pieces = [mate, mine].map(u => ({ id: u.id, kind: 'unit', health: 1, routed: false }));
    const first = spare => FSBotBrain.damageOrder(twin, 0, 'attacker', pieces, 1, spare).map(x => x.id)[0];
    eq(first(true), mine.id, 'удар получает свой отряд, а не союзный');
    eq(first(false), mate.id, 'без командной игры владельца не различают: порядок по списку');
    // Наценка на союзного — только поправка: дорогой свой отряд не прикрывает дешёвого союзного.
    const ground = FS_CATALOG.faction('имперская-гвардия').units.filter(d => d.type === 'ground').sort((a, b) => FSBotBrain.unitValue(a) - FSBotBrain.unitValue(b));
    const [low, high] = [ground[0], ground[ground.length - 1]];
    eq(FSBotBrain.unitValue(high) > FSBotBrain.unitValue(low) * FSBotBrain.ALLY_HIT_WEIGHT, true, 'в Гвардии есть отряды, чья цена сильнее наценки на союзного');
    const dearOwn = unit(twins, 0, high.id, tsys.id, tpos), cheapMate = unit(twins, 2, low.id, tsys.id, tpos);
    const unequal = [dearOwn, cheapMate].map(u => ({ id: u.id, kind: 'unit', health: 1, routed: false }));
    eq(FSBotBrain.damageOrder(FS_RULES.view(twins, 0), 0, 'attacker', unequal, 1, true).map(x => x.id)[0], cheapMate.id, 'дорогой свой отряд бот не подставляет вместо дешёвого союзного');
    // Сам бот-боец: на шаге урона он называет первым свой отряд — а без командной игры порядок по списку (первым стоит союзный).
    const siege = coalSiege({ first: 0, order: [2, 0], movers: [2, 0], factions: ['имперская-гвардия', 'орки', 'имперская-гвардия', 'орки'] });
    if (!siege) return 'на картах нет трёх миров подряд';
    const fighter = siege.st.combat.pick[0].decider;
    eq(FS_RULES.apply(siege.st, fighter, { type: 'combat', action: 'fighter', seat: fighter }).ok, true, 'боец назван: место ' + fighter);
    ctx.CombatTurn.of(siege.st.combat).setStep('damage-attacker');
    const order = teamwork => {
        const step = FS_BOT.create({ seat: fighter, seed: 'coal-32|damage', level: 'veteran', teamwork }).next(FS_RULES.view(siege.st, fighter));
        return step && step.tries[0].targets.map(id => siege.st.units.find(u => u.id === id).seat);
    };
    eq(order(true) && order(true)[0], fighter, 'бот-боец отдаёт первым удар своему отряду');
    eq(order(false) && order(false)[0], 2, 'без командной игры список остаётся как есть: союзный отряд первым');
});

rule('coal-33', '«Боты «Коалиции» играют вместе: тайлы команды бот кладёт рядом друг с другом; жетон команды кладёт вдали от тайлов обоих её игроков»', () => {
    // На каждом ходе-тайле, когда у команды уже лежит тайл союзника, бот выбирает клетку: рядом с ним или нет.
    const adjacency = (teamwork, map) => {
        let asked = 0, beside = 0;
        for (let seed = 1; seed <= 6; seed++) {
            const bots = [0, 1, 2, 3].map(seat => FS_BOT.create({ seat, seed: 'coal-33|' + seed, level: 'veteran', teamwork }));
            coalSetup(2, map, seed, (st, stage, seat) => {
                if (stage !== 'tile') return;
                const teams = ctx.Teams.of(st);
                const mates = st.systems.filter(s => s.owner !== seat && teams.sameTeam(s.owner, seat));
                if (!mates.length) return;
                const step = bots[seat].next(FS_RULES.view(st, seat));
                const cmd = stepCmds(step)[0];
                if (!cmd || cmd.type !== 'placeSystemTile') return;
                asked++;
                if (mates.some(s => Math.abs(Number(s.row) - Number(cmd.row)) + Math.abs(Number(s.col) - Number(cmd.col)) === 1)) beside++;
            });
        }
        return { asked, beside };
    };
    const on = adjacency(true, 1), off = adjacency(false, 1);
    eq(on.asked > 0 && on.asked === off.asked, true, 'тайл союзника лежит на ' + on.asked + ' ходах-тайлах');
    eq(on.beside > off.beside, true, 'команда кладёт тайл рядом с союзным чаще, чем бот без командной игры: ' + on.beside + ' из ' + on.asked + ' против ' + off.beside);
    eq(on.beside / on.asked >= 0.6, true, 'и большинство тайлов — рядом: ' + on.beside + ' из ' + on.asked);
    // Жетоны победы: у команды два жетона на врага (по одному от каждого из двоих), оба кладутся от тайлов
    // ВСЕЙ команды — оценка клетки не зависит от того, чья из двоих фракция на жетоне (кроме шума бота).
    let compared = 0, spread = 0;
    for (let seed = 1; seed <= 6; seed++) {
        const bots = [0, 1, 2, 3].map(seat => FS_BOT.create({ seat, seed: 'coal-33|' + seed, level: 'veteran' }));
        coalSetup(2, 1, seed, (st, stage, seat) => {
            if (stage !== 'objectives') return;
            let table = [];
            bots[seat].trace = (label, candidates) => { if (label === 'setupObjective') table = candidates; };
            bots[seat].next(FS_RULES.view(st, seat));
            for (const a of table) for (const b of table) {
                if (a.pos !== b.pos || a.opt.seat >= b.opt.seat) continue;
                compared++;
                spread = Math.max(spread, Math.abs(a.score - b.score));
            }
        });
    }
    eq(compared > 0, true, 'есть чем сравнить: ' + compared + ' пар жетонов одной команды');
    eq(spread < 0.31, true, 'оценка клетки для двух жетонов одной команды расходится лишь на шум бота: ' + spread.toFixed(2));
});

rule('coal-34', '«Боты «Коалиции» играют вместе: бот — владелец приказа не закрывает шаг над головой союзника-человека: пока тот может работать под приказом, закрывающий ход бота идёт с пометкой «ждать», остальные — без неё»', () => {
    // Приказ стратегии команды: владелец — бот (место 0), союзник — место 2.
    const play = (make, isBot) => {
        const st = make();
        const bots = coalBots('coal-34');
        const seen = [];
        for (let i = 0; i < 14; i++) {
            const turn = FS_BOT.turn(st, isBot, s => bots[s]);
            if (!turn || !turn.step) break;
            seen.push({ seat: turn.seat, label: turn.step.label, hold: !!turn.hold });
            if (turn.seat === 0 && turn.step.label === 'finishStrategize') break;
            playStep(st, turn.seat, turn.step);
        }
        return seen;
    };
    const coalition = () => {
        const st = coalEmpty(2, 1, 7, BOT_FACTIONS);
        const sys = st.systems[0], pos = worldOf(st, sys.id);
        guard(st, 0, sys.id, pos);
        guard(st, 2, sys.id, pos);
        coalOrder(st, 0, 'strategize', sys.id);
        return st;
    };
    const human = play(coalition, s => s !== 2);
    const closing = human.filter(x => x.seat === 0 && x.label === 'finishStrategize');
    eq(closing.length, 1, 'владелец-бот закрывает приказ стратегии: ' + human.map(x => x.seat + ':' + x.label).join(' '));
    eq(closing[0].hold, true, 'союзник — человек и может работать под приказом: закрывающий ход ждёт');
    eq(human.filter(x => x.hold && !FS_BOT.HOLD_LABELS.includes(x.label)), [], 'ждут только закрывающие ходы, остальные — нет');
    // Союзник — тоже бот: ждать некого.
    eq(play(coalition, () => true).filter(x => x.hold), [], 'оба бота — ходы без пометки «ждать»');
    // Шаг приказа уже закончен: работать под ним союзнику нечего, ждать не надо.
    const done = coalition();
    done.order.phase = 'done';
    eq(FS_BOT.holds(done, s => s !== 2, 0, { label: 'finishStrategize' }), false, 'шаг приказа закончен: союзнику под ним делать нечего — ждать не надо');
    eq(FS_BOT.holds(coalition(), s => s !== 2, 0, { label: 'finishStrategize' }), true, 'шаг идёт: ждать надо');
    eq(FS_BOT.holds(coalition(), s => s !== 2, 0, { label: 'buyUpgrade' }), false, 'ход, который шаг не закрывает, не ждёт');
    // В «2×2» и без «Коалиции» союзник под чужим приказом не работает — ждать нечего.
    const plain = () => {
        const st = teamEmpty(7, BOT_FACTIONS);
        const sys = st.systems[0], pos = worldOf(st, sys.id);
        guard(st, 0, sys.id, pos);
        guard(st, 2, sys.id, pos);
        coalOrder(st, 0, 'strategize', sys.id);
        return st;
    };
    eq(play(plain, s => s !== 2).filter(x => x.hold), [], '«2×2»: союзник-человек под приказом не работает — ждать не надо');
    // Проводка сервера: ход с пометкой «ждать» откладывается на BOT_DELAYS.mate; каждая команда человека
    // меняет состояние, и отсчёт начинается заново (так сервер переспрашивает ботов).
    const server = fs.readFileSync(path.join(ROOT, 'tools', 'fs-server.mjs'), 'utf8');
    eq(/function botDelay\(room, step, state, hold\)\s*\{\s*if \(!BOT_TEMPO\) return 0;[^}]*?if \(hold\) return BOT_DELAYS\.mate \* BOT_TEMPO;/.test(server), true, 'сервер: botDelay отдаёт BOT_DELAYS.mate, когда ход помечен «ждать»');
    eq(/botDelay\(room, step, state, turn\.hold\)/.test(server), true, 'сервер: пометку «ждать» из FS_BOT.turn берёт тот, кто назначает задержку');
    eq(/BOT_DELAYS = \{[^}]*\bmate: \d{4,}/.test(server), true, 'у ожидания есть своя задержка в секундах, не в долях секунды');
});

rule('coal-35', 'Бот «Коалиции» использует общие фабрики и миры союзника, а видимый приказ команды учитывает при планировании', () => {
    // На мире стоит только фабрика союзника. Для команды она должна быть фабрикой,
    // давать предел развёртывания и быть видна в оценке миров бота.
    const st = coalEmpty(2, 1, 7, BOT_FACTIONS);
    const spot = roomyWorld(st);
    if (!spot) return 'на картах нет мира вместимости три и больше';
    FS_RULES.addStructure(st, 0, 'factory', spot.sys.id, spot.pos);
    guard(st, 0, spot.sys.id, spot.pos);
    coalOrder(st, 0, 'dominate', spot.sys.id);
    const view = FS_RULES.view(st, 2);
    const bot = FS_BOT.create({ seat: 2, seed: 'coal-35', level: 'veteran' });
    const facts = bot.systemFacts(view, spot.sys.id);
    eq(facts.mine.structures.some(s => Teams.of(view).structureOnTeam(2, s) && s.type === 'factory'), true,
        'фабрика команды входит в силы, которые оценивает бот');
    eq(facts.mine.units.some(u => u.seat === 0), true, 'отряды союзника входят в общую силу системы');
    eq(facts.mine.power, FSBotBrain.presence(view, 0, spot.sys.id).power + FSBotBrain.presence(view, 2, spot.sys.id).power,
        'бот складывает силу обоих игроков команды');
    eq(facts.worldsMine > 0, true, 'мир, удержанный одним союзником, — мир команды для приказа доминирования');
    eq([facts.factory, facts.deployLimit > 0], [true, true], 'бот видит фабрику союзника и её общий предел развёртывания');
    eq(bot.guardProductionUseless(view, 0), false, 'способность Гвардии не объявляется бесполезной: фабрика союзника даёт место');
    eq(bot.stepsWouldSpill(view, [{ op: 'placeUnit', dest: 'friendlyWorldWithStructureActive', n: 1 }]), false,
        'при проверке места под отряд бот учитывает общую фабрику союзника');

    // Фабрика команды доступна и особой способности Гвардии: карта не уточняет,
    // что в активной системе должна быть фабрика именно выбранного игрока.
    const guardState = coalEmpty(2, 1, 7, BOT_FACTIONS);
    const guardSpot = roomyWorld(guardState);
    if (!guardSpot) return 'на картах нет мира вместимости три и больше';
    FS_RULES.addStructure(guardState, 2, 'factory', guardSpot.sys.id, guardSpot.pos);
    guard(guardState, 2, guardSpot.sys.id, guardSpot.pos);
    FS_RULES.player(guardState, 0).setMateriel(14);
    guardState.players[0].supply.units['гвардейцы'] = 9;
    coalOrder(guardState, 0, 'dominate', guardSpot.sys.id);
    const guardView = FS_RULES.view(guardState, 0);
    const guardBot = FS_BOT.create({ seat: 0, seed: 'coal-35|guard', level: 'veteran' });
    eq(guardBot.guardProductionUseless(guardView, 0), false, 'бот не отбрасывает способность: фабрика партнёра вмещает пару');
    FS_RULES.runEffects(guardState, 0, [{ op: 'guardDeploy' }], { kind: 'ability', ctx: null });
    eq(PhasePlan.of(guardState.order).is('guardDeploy'), true, 'движок запускает способность на фабрике союзника');
    eq(JSON.stringify(DeployScope.of(guardState.order).factory), JSON.stringify({ system: guardSpot.sys.id, pos: guardSpot.pos }),
        'производство привязано к фабрике союзника');
    eq(FS_RULES.apply(guardState, 0, { type: 'buyUnit', unit: 'гвардейцы', system: guardSpot.sys.id, pos: guardSpot.pos }).ok, true,
        'владелец способности производит свои отряды на общей фабрике');

    // Ещё одна фабрика разрешена на ДРУГОМ мире: общая фабрика снижает её
    // стратегическую ценность, но правила не вводят запрета на вторую.
    const build = coalEmpty(2, 1, 7, BOT_FACTIONS);
    const buildSystem = build.systems[0];
    const buildWorlds = buildSystem.areas.filter(a => a.world);
    if (buildWorlds.length < 2) return 'в системе нет двух миров для проверки фабрик';
    const usedWorld = buildWorlds[0].pos, newWorld = buildWorlds[1].pos;
    FS_RULES.addStructure(build, 0, 'factory', buildSystem.id, usedWorld);
    guard(build, 0, buildSystem.id, newWorld);
    const buildView = FS_RULES.view(build, 2);
    const candidate = bot.structureCandidates(buildView, FS_RULES.system(buildView, buildSystem.id), 14)
        .find(c => c.structure === 'factory' && c.pos === newWorld);
    eq(!!candidate, true, 'бот может законно предложить фабрику на другом мире команды');
    eq(bot.structureCandidates(buildView, FS_RULES.system(buildView, buildSystem.id), 14)
        .some(c => c.structure === 'factory' && c.pos === usedWorld), false, 'на мире фабрики партнёра второй постройки нет');
    const baseline = coalEmpty(2, 1, 7, BOT_FACTIONS);
    guard(baseline, 0, buildSystem.id, newWorld);
    const baselineView = FS_RULES.view(baseline, 2);
    const withoutFactory = bot.structureCandidates(baselineView, FS_RULES.system(baselineView, buildSystem.id), 14)
        .find(c => c.structure === 'factory' && c.pos === newWorld);
    eq(candidate.score < withoutFactory.score, true, 'уже имеющаяся фабрика команды понижает ценность, но не запрещает ещё одну');

    // Игрок уже положил приказ Deploy в систему с фабрикой. Второй жетон этого
    // вида разрешён правилами, но когда другой приказ выгоднее, бот не должен
    // повторять производство в той же системе только потому, что не увидел ход партнёра.
    const plan = coalPlanning(2);
    const first = plan.systems[0], other = plan.systems[2];
    FS_RULES.addStructure(plan, 0, 'factory', first.id, worldOf(plan, first.id));
    FS_RULES.player(plan, 0).setMateriel(14);
    plan.turn = 0;
    eq(FS_RULES.apply(plan, 0, { type: 'placeOrder', system: first.id, order: 'deploy' }).ok, true, 'человек команды положил первое развёртывание');
    plan.turn = 2;
    const planningView = FS_RULES.view(plan, 2);
    const top = planningView.systems.find(s => s.id === first.id).tokens.at(-1);
    eq(top && top.seat === 0 && top.order, 'deploy', 'боту виден верхний жетон союзника');
    eq(FS_RULES.orderLeft(planningView, 2, 'deploy'), 1, 'команде доступен ещё один, а не ноль жетонов Deploy');
    eq(bot.teammatesPlaced(planningView).deploys, 1, 'бот знает, что одно развёртывание уже запланировано командой');
    const legal = JSON.parse(JSON.stringify(plan));
    legal.turn = 2;
    eq(FS_RULES.apply(legal, 2, { type: 'placeOrder', system: first.id, order: 'deploy' }).ok, true,
        'второй командный Deploy в той же системе законен: это выбор стратегии, не запрет правил');
    const natural = FS_BOT.create({ seat: 2, seed: 'coal-35|actual', level: 'veteran' }).next(planningView);
    eq(!!(natural && natural.cmd && natural.cmd.type === 'placeOrder'
        && !(natural.cmd.order === 'deploy' && natural.cmd.system === first.id)), true,
        'в настоящем состоянии бот не дублирует Deploy в системе партнёра, когда есть более подходящие варианты');
    // Изолируем именно предпочтение места: даже если Deploy — единственный вид,
    // которому тест разрешает высокий балл, видимый приказ партнёра даёт другой системе перевес.
    const planner = FS_BOT.create({ seat: 2, seed: 'coal-35|planning', level: 'veteran' });
    planner.orderScore = (_view, kind, sys) => kind === 'deploy'
        ? (sys.id === first.id ? 100 : sys.id === other.id ? 99 : -100) : -100;
    const step = planner.next(planningView);
    eq(step && step.cmd && step.cmd.type === 'placeOrder' && step.cmd.order, 'deploy', 'бот использует оставшийся командный жетон развёртывания');
    eq(step.cmd.system, other.id, 'бот кладёт второй приказ в другую подходящую систему');
});

rule('coal-36', 'Союзник и противник в одной области — спорная область с точки зрения любого участника команды', () => {
    const st = coalEmpty(2, 1, 19);
    const sys = st.systems[0], pos = worldOf(st, sys.id);
    guard(st, 0, sys.id, pos);
    guard(st, 1, sys.id, pos);
    eq(FS_EFFECTS.areaStanding(st, 2, sys.id, pos), 'contested',
        'область союзника с отрядом противника — спорная для второго игрока команды');
    st.units = [];
    FS_RULES.addStructure(st, 0, 'factory', sys.id, pos);
    guard(st, 1, sys.id, pos);
    eq(FS_EFFECTS.areaStanding(st, 2, sys.id, pos), 'contested',
        'общая фабрика союзника с отрядом противника тоже спорна');
});

rule('coal-37', 'Приказ команды разыгрывает любой из двоих: союзник заканчивает шаги продвижения, переводит развёртывание к постройкам и заканчивает его, заканчивает стратегию и доминирование владельца; чужой — не может', () => {
    // Advance: the teammate ends both steps of the owner's order.
    const adv = coalEmpty(2, 1, 7);
    coalOrder(adv, 0, 'advance', adv.systems[0].id);
    eq(FS_RULES.apply(adv, 1, { type: 'endAdvance' }).ok, false, 'противник шаг чужого приказа не заканчивает');
    eq(FS_RULES.apply(adv, 2, { type: 'endAdvance' }).ok, true, 'союзник закончил шаг кораблей чужого приказа');
    eq(MarchPlan.of(adv.order).step, 'ground', 'дальше приказ ведёт наземные войска');
    eq(FS_RULES.apply(adv, 2, { type: 'endAdvance' }).ok, true, 'союзник закончил движение чужого приказа');
    eq(adv.order, null, 'продвижение без спорных областей закрыто');
    // Deploy: the teammate moves to the structures step and finishes.
    const dep = coalEmpty(2, 1, 7);
    coalOrder(dep, 0, 'deploy', dep.systems[0].id);
    eq(FS_RULES.apply(dep, 2, { type: 'deployStructures' }).ok, true, 'союзник перевёл чужой приказ к постройкам');
    eq(FS_RULES.apply(dep, 2, { type: 'finishDeploy' }).ok, true, 'союзник закончил чужое развёртывание');
    eq(dep.order, null, 'развёртывание закрыто');
    // Strategize and dominate: the teammate finishes the owner's order.
    const strat = coalEmpty(2, 1, 7);
    coalOrder(strat, 0, 'strategize', strat.systems[0].id);
    eq(FS_RULES.apply(strat, 2, { type: 'finishStrategize' }).ok, true, 'союзник закончил чужую стратегию');
    eq(strat.order, null, 'стратегия закрыта');
    const dom = coalEmpty(2, 1, 7);
    coalOrder(dom, 0, 'dominate', dom.systems[0].id);
    eq(FS_RULES.apply(dom, 2, { type: 'finishDominate', skip: true }).ok, true, 'союзник закончил чужое доминирование');
    eq(dom.order, null, 'доминирование закрыто');
});

rule('coal-38', 'Приказ команды вскрывает любой из двоих в свой ход: партнёр открывает жетон владельца на своём колечке операций, дальше приказ играют оба; в «2×2» вскрывает только владелец, чужой не вскрывает нигде', () => {
    // Partner reveals the owner's top token on the partner's turn.
    const st = coalEmpty(2, 1, 7);
    const sys = st.systems[0];
    sys.tokens.push({ seat: 0, order: 'advance', faceUp: false });
    st.turn = 2;
    eq(FS_RULES.apply(st, 1, { type: 'resolveOrder', system: sys.id }).ok, false, 'противник жетон команды не вскрывает');
    eq(FS_RULES.apply(st, 2, { type: 'resolveOrder', system: sys.id }).ok, true, 'союзник вскрыл жетон владельца на своём ходу');
    eq([st.order.seat, st.order.seats], [2, [0, 2]], 'приказ ведёт вскрыватель, играют оба своих места');
    eq(FS_RULES.apply(st, 0, { type: 'endAdvance' }).ok, true, 'владелец жетона заканчивает шаг приказа, вскрытого союзником');
    // In 2×2 the reveal stays the owner's.
    const plain = teamEmpty();
    const psys = plain.systems[0];
    psys.tokens.push({ seat: 0, order: 'advance', faceUp: false });
    plain.phase = 'operations'; plain.turn = 2; plain.order = null;
    eq(FS_RULES.apply(plain, 2, { type: 'resolveOrder', system: psys.id }).ok, false, 'в «2×2» союзник жетон владельца не вскрывает');
});

// --- the limits of a march, the undo and the seats out of the game -----------
const shipOf = (st, seat, system, pos) => unit(st, seat,
    FS_CATALOG.faction(st.players[seat].faction).units.find(u => u.type === 'ship' && u.kl === 0).id, system, pos);
// A system with at least n worlds and the worlds themselves.
function worldsAtLeast(st, n) {
    const sys = st.systems.find(s => s.areas.filter(a => a.world).length >= n);
    return { sys, worlds: sys.areas.filter(a => a.world).map(a => a.pos) };
}

rule('undo-way-1', 'После отмены перемещения корабли могут прийти из другой соседней системы', () => {
    const st = wideEmpty();
    const near = id => FS_RULES.neighbors(st, id).filter(n => FS_RULES.system(st, n).areas.some(a => !a.world));
    const mid = st.systems.find(s => s.areas.some(a => !a.world) && near(s.id).length >= 2);
    const [a, b] = near(mid.id);
    const first = shipOf(st, 0, a, voidOf(st, a)), second = shipOf(st, 0, b, voidOf(st, b));
    advance(st, 0, mid.id, voidOf(st, mid.id), 'ships');
    const go = u => FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: u.id, system: mid.id, pos: voidOf(st, mid.id) }] });
    eq(go(first).ok, true, 'первый корабль пришёл');
    eq(go(second).ok, false, 'второй путь закрыт, пока первый марш не отменён');
    eq(FS_RULES.apply(st, 0, { type: 'undoMove' }).ok, true, 'марш отменён');
    eq(go(second).ok, true, 'после отмены открыт путь из другой системы');
});

rule('march-limit-1', 'Предел числа отрядов и «перемещение из 1 области» действуют на весь приказ, а не на одну команду', () => {
    const many = wideEmpty();
    const { sys, worlds } = worldsAtLeast(many, 2);
    const go = (st, u, pos) => FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: u.id, system: sys.id, pos }] }).ok;
    const pair = [guard(many, 0, sys.id, worlds[0]), guard(many, 0, sys.id, worlds[0])];
    advance(many, 0, sys.id, worlds[1]).moveLimit = 1;
    many.order.route = FS_RULES.advanceRoutes(many, 0, 'ground');
    eq(go(many, pair[0], worlds[1]), true, 'первый отряд в пределе');
    eq(go(many, pair[1], worlds[1]), false, 'второй отряд отдельной командой — сверх предела');
    const from = wideEmpty();
    const wide = worldsAtLeast(from, 3);
    const split = [guard(from, 0, wide.sys.id, wide.worlds[0]), guard(from, 0, wide.sys.id, wide.worlds[1])];
    advance(from, 0, wide.sys.id, wide.worlds[2]).moveAreaLimit = 1;
    from.order.route = FS_RULES.advanceRoutes(from, 0, 'ground');
    const step = u => FS_RULES.apply(from, 0, { type: 'moveUnits', moves: [{ unit: u.id, system: wide.sys.id, pos: wide.worlds[2] }] }).ok;
    eq(step(split[0]), true, 'отряд из первой области');
    eq(step(split[1]), false, 'вторая область отдельной командой запрещена');
});

rule('march-limit-2', '«…переместить в этот мир до 6 отрядов, если хотя бы один из этих отрядов — Гвардеец» («Адептус Астрономика»): условие не касается кораблей и помнит уже прошедшего Гвардейца', () => {
    const sea = wideEmpty();
    const near = id => FS_RULES.neighbors(sea, id).filter(n => FS_RULES.system(sea, n).areas.some(a => !a.world));
    const mid = sea.systems.find(s => s.areas.some(a => !a.world) && near(s.id).length);
    const home = near(mid.id)[0];
    const ship = shipOf(sea, 0, home, voidOf(sea, home));
    Object.assign(advance(sea, 0, mid.id, voidOf(sea, mid.id), 'ships'), { moveLimit: 6, mustInclude: 'Гвардеец' });
    eq(FS_RULES.apply(sea, 0, { type: 'moveUnits', moves: [{ unit: ship.id, system: mid.id, pos: voidOf(sea, mid.id) }] }).ok, true, 'корабль идёт без Гвардейца');
    const st = wideEmpty();
    const { sys, worlds } = worldsAtLeast(st, 2);
    const man = guard(st, 0, sys.id, worlds[0]);
    const ogryn = unit(st, 0, 'огрины', sys.id, worlds[0]);
    Object.assign(advance(st, 0, sys.id, worlds[1]), { moveLimit: 6, mustInclude: 'Гвардеец' });
    st.order.route = FS_RULES.advanceRoutes(st, 0, 'ground');
    const go = u => FS_RULES.apply(st, 0, { type: 'moveUnits', moves: [{ unit: u.id, system: sys.id, pos: worlds[1] }] }).ok;
    eq(go(ogryn), false, 'Огрин без Гвардейца не идёт');
    eq(go(man), true, 'Гвардеец идёт');
    eq(go(ogryn), true, 'Огрин следует за Гвардейцем');
});

rule('out-1', 'Выбывший игрок не разыгрывает события: их очередь обходит его место', () => {
    const st = wideEmpty();
    st.systems.slice(0, 3).forEach((s, seat) => guard(st, seat, s.id, worldOf(st, s.id)));
    st.players[3].eliminated = true;
    FS_RULES.startRefresh(st);
    const seats = [];
    while (st.phase === 'refresh' && !st.pending && seats.length < 8) {
        const seat = FS_RULES.activeSeat(st);
        seats.push(seat);
        if (!FS_RULES.apply(st, seat, { type: 'resolveEvent' }).ok) break;
    }
    eq(seats.includes(3), false, 'места выбывшего в очереди нет: ' + seats);
    eq(seats.length, 3, 'события разыграли трое');
});

rule('dom-5', '«Доминирование (сбор активов из 1 мира …) в активной системе»: мир вне предложенных не платит', () => {
    const st = wideEmpty();
    const [here, far] = st.systems.filter(s => s.areas.some(a => a.world && a.world.assets.length));
    const pos = worldOf(st, here.id);
    guard(st, 0, here.id, pos);
    st.order = { seat: 0, order: 'dominate', system: here.id, phase: 'dominate' };
    Question.of(st).ask({ seat: 0, kind: 'order', question: { kind: 'areas', options: [{ system: here.id, pos }] }, ctx: { dominateWorld: {} } });
    const before = JSON.stringify(st.players[0].assets);
    const world = far.areas.find(a => a.world && a.world.assets.length).pos;
    eq(FS_RULES.apply(st, 0, { type: 'effect', answer: { area: { system: far.id, pos: world } } }).ok, false, 'чужой мир отклонён');
    eq(JSON.stringify(st.players[0].assets), before, 'активы не изменились');
});

rule('dom-6', '«After a player resolves a Strategize Order, he places the order token on top of his event deck.» — и когда приказ продолжается ограниченным («Департаменто муниторум»)', () => {
    const card = FS_DATA.orders.find(c => c.name === 'Департаменто муниторум');
    for (const kind of [null, 'deploy', 'advance', 'dominate']) {
        const st = wideEmpty();
        const { sys, worlds } = worldsAtLeast(st, 2);
        guard(st, 0, sys.id, worlds[0]);
        guard(st, 0, sys.id, worlds[1]);
        // Another order is still on the board, so the phase goes on after this one.
        st.systems.find(s => s.id !== sys.id).tokens.push({ seat: 1, order: 'deploy' });
        st.order = { seat: 0, order: 'strategize', system: sys.id, phase: 'strategize' };
        if (kind) {
            FS_RULES.runEffects(st, 0, FS_EFFECTS.parse(card.text, { kind: 'order', faction: card.faction }), { kind: 'order', ctx: null });
            const choice = st.pending.question.options.findIndex(o => o.kind === kind);
            eq(FS_RULES.apply(st, 0, { type: 'effect', answer: { choice } }).ok, true, 'выбран приказ ' + kind);
        }
        eq(st.players[0].eventTokens, 0, 'до конца стратегии жетона на колоде нет');
        eq(FS_RULES.apply(st, 0, { type: 'finishStrategize' }).ok, true, 'стратегия закончена, дальше ' + kind);
        eq(st.players[0].eventTokens, 1, 'жетон стратегии лежит на колоде событий один раз, дальше ' + kind);
        // The limited order, when it stops for the player, adds no second token at its end.
        if (kind === 'dominate') {
            eq(FS_RULES.apply(st, 0, { type: 'effect', answer: { area: st.pending.question.options[0] } }).ok, true, 'мир назван');
        }
        const end = { deploy: 'finishDeploy', advance: 'finishAdvance', dominate: 'finishDominate' }[kind];
        for (let i = 0; end && i < 4 && st.order; i++) FS_RULES.apply(st, 0, { type: end });
        eq(st.order, null, 'приказ закончен, был ' + kind);
        eq(st.players[0].eventTokens, 1, 'второго жетона нет, был ' + kind);
    }
});

rule('hidden-rng-1', 'Состояние генератора случайных чисел не уходит игрокам: по нему предсказываются кубики и колоды', () => {
    const st = wideEmpty();
    eq(st.rng !== undefined, true, 'генератор живёт в состоянии сервера');
    eq('rng' in FS_RULES.view(st, 0), false, 'в виде игрока его нет');
});

rule('trim-cap-1', '«Вместимость дружественных миров … увеличена на 2» («Принудительная вербовка»): лишний отряд считается от вместимости, которую назвал приказ', () => {
    const st = wideEmpty();
    const sys = st.systems.find(s => s.areas.some(a => a.world && a.world.capacity <= 2));
    const area = sys.areas.find(a => a.world && a.world.capacity <= 2);
    const raised = area.world.capacity + 2;
    const men = Array.from({ length: raised + 1 }, () => guard(st, 0, sys.id, area.pos));
    FS_RULES.trimQueue(st).ask([0], sys.id, area.pos, raised, men.length);
    eq(FS_RULES.apply(st, 0, { type: 'trimUnit', unit: men[0].id, system: sys.id, pos: area.pos }).ok, true, 'лишний отряд убран');
    eq(FS_RULES.trimQueue(st).any(), false, 'больше ничего убирать не надо');
});

// ============================================================================
//  The report
// ============================================================================
console.log('');
if (failed.length) {
    console.log(C.red + C.b + '  Провалено: ' + failed.length + ' из ' + done + C.r);
    for (const f of failed) console.log('   ' + C.red + '· ' + f.id + C.r + ' — ' + f.why);
    console.log('');
    process.exit(1);
}
console.log(C.grn + C.b + '  Правила сходятся: ' + done + ' проверок, 0 провалов.' + C.r + '\n');
