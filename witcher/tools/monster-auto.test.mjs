// «Способность монстра не ждёт игрока, которого нет за столом».
//
// The reference case: the Troll's discard ability «Кожа как камень» says “the player controlling the
// monster chooses 1 card of the monster's discard…” — in a solo game nobody controls the monster but
// the game itself, so the ability stalled the table waiting for a decision that could not arrive.
// Every such card must be automated for the side the game plays (solo, a bot seat, a seat handed to
// a bot), and every prompt must be addressed to a live seat with an answer it can actually give.
//
// This audit walks *all* large monster cards (29 base + Koshchei + Dagon), their discard abilities,
// their 120 special attacks and the 8 legendary monsters, in a solo game and at tables of 2–3 real
// seats, and holds the engine to three invariants after every step:
//   • a prompt always belongs to a seat that exists at this table,
//   • a prompt always offers a choice that can be made,
//   • the table is never left with nobody to act (no silent freeze).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import { resolvePrompts } from './test-helpers.mjs';
import { createGame, apply, options, actingSeat, actingSeats } from '../shared/engine/core.mjs';
import { push, run, ctxs } from '../shared/engine/flow.mjs';
import { viewFor } from '../shared/view.mjs';
import { botCommand } from '../shared/bots.mjs';
import { findChain } from '../shared/engine/vuln.mjs';
import { MONSTER, CARDS } from '../shared/engine/util.mjs';
import { BIG, ATTACKS } from '../shared/data/vuln-data.mjs';
import { BIGCARDS, LEGENDS } from '../shared/data/gen-data.mjs';
import { LEGEND } from '../shared/data/legend-data.mjs';
import { DAGON_LOC, TRACK_TOP } from '../shared/data/skellige-data.mjs';
import { sailMoves } from '../shared/engine/skellige.mjs';
import { normalizeExp } from '../shared/data/rules-data.mjs';
import { playGame } from './sim.mjs';
import { TRAIL_ALL } from './scenarios.mjs';
import { auditCards, engineDecisions } from './monster-audit.mjs';

const ROOT = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
const ALL_BIG = [...BIGCARDS, BIG['MON-29']];          // Dagon — своя проверка ниже
const ROMAN = ['I', 'II', 'III', 'IV'];
/** Decisions the *monster's* side makes; the game must take them itself when no player controls it. */
const MONSTER_SIDE = ['vPoolDo', 'lateTypeChosen'];

const ok = (r) => assert.ok(r.ok, r.err);
const step = (st, ...s) => { push(st, ...s); run(st); };

// ---------------------------------------------------------------------------------------------
// Tables: solo (the game plays the monster itself) and tables with 1–3 live seats.
// ---------------------------------------------------------------------------------------------
const MODES = {
    solo: { players: 1, bots: [0] },
    'двое живых': { players: 2, bots: [0, 0] },
    'двое, контроль у бота': { players: 2, bots: [0, 1] },
    'двое, контроль сдан боту': { players: 2, bots: [0, 0], away: [1] },
    'трое живых': { players: 3, bots: [0, 0, 0] },
};
function game(mode, { exp = TRAIL_ALL, seed = 5 } = {}) {
    const m = MODES[mode];
    const st = createGame({ seed, exp, players: Array.from({ length: m.players }, (_, i) => ({ name: 'P' + i, school: ['wolf', 'cat', 'bear', 'viper', 'griffin'][i], bot: m.bots[i] })) });
    for (const i of m.away || []) st.players[i].away = true;
    resolvePrompts(st, apply);
    return st;
}

/** Every prompt that is waiting anywhere in the table (the unpacked turn and the parked ones). */
const pending = (st) => [st.prompt, ...ctxs(st).map(c => c.prompt)].filter(Boolean);

/** The three invariants: a live addressee, an answerable request, and somebody able to act. */
function assertLive(st, tag) {
    for (const pr of pending(st)) {
        assert.ok(Number.isInteger(pr.seat) && st.players[pr.seat], `${tag}: запрос «${pr.title || pr.op}» адресован месту ${pr.seat}, которого нет за столом`);
        if (pr.kind === 'cards' || pr.kind === 'dice') assert.ok((pr.ids || []).length >= pr.min, `${tag}: запрос «${pr.title || pr.op}» требует ${pr.min} карт(ы), а предложено ${(pr.ids || []).length}`);
        else if (pr.kind === 'choice') assert.ok((pr.options || []).some(o => !o.disabled), `${tag}: запрос «${pr.title || pr.op}» без доступных вариантов`);
        else assert.fail(`${tag}: неизвестный вид запроса ${pr.kind}`);
    }
    if (st.stage === 'over') return;
    const choosing = st.turn && !st.turn.ended && st.turn.phase > 1 && !st.fight;   // picking a phase II action
    assert.ok(actingSeats(st).length > 0 || choosing, `${tag}: за столом никому нечего делать (запрос ${st.prompt && st.prompt.op})`);
}

/** Answer the pending prompt as its own addressee would: a real player, a bot, or «away». */
function answerPending(st, tag) {
    const pr = st.prompt || ctxs(st).map(c => c.prompt).find(Boolean);
    if (!pr) return false;
    assertLive(st, tag);
    let cmd;
    if (pr.kind === 'choice') cmd = { t: 'answer', choice: pr.options.find(o => !o.disabled).id };
    else if (pr.ui === 'combo') cmd = { t: 'answer', ids: findChain(pr.ids, pr.min) || pr.ids.slice(0, pr.min) };
    else cmd = { t: 'answer', ids: (pr.ids || []).slice(0, pr.min || 0) };
    ok(apply(st, pr.seat, cmd));
    assertLive(st, tag);
    return true;
}
/** Play the table out until the fight is back at the witcher's decision (or the game is over). */
function settle(st, tag, { until = null, limit = 60 } = {}) {
    const seen = [];
    for (let i = 0; i < limit; i++) {
        if (until && until()) return seen;
        const pr = st.prompt || ctxs(st).map(c => c.prompt).find(Boolean);
        if (pr) seen.push(pr.op + '@' + pr.seat);
        if (!answerPending(st, tag)) return seen;
    }
    assert.fail(`${tag}: за ${limit} ответов стол не пришёл к решению игрока`);
}

/** Seat 0 fights `mon` and stands at its witcher stage. A track token is not required. */
function fightWith(st, mon) {
    const p = st.players[0];
    const slot = st.slots.find(s => s.mon);
    slot.mon = mon;
    p.loc = slot.token; st.turn.moved = true;
    if (mon === 'MON-06') p.elixirs.push(st.elixirDeck.shift());   // Архиспора: битва только за эликсир
    ok(apply(st, 0, { t: 'fight' }));
    settle(st, `бой с ${mon}`, { until: () => st.fight && st.fight.stage === 'witcher' });
    assert.ok(st.fight && st.fight.mon === mon, `бой с ${mon} не начался`);
    return st.fight;
}
/** Reveal `card` as the monster's next attack. */
function monsterReveals(st, card, tag) {
    const f = st.fight;
    f.life.unshift(card);
    f.stage = 'busy';
    step(st, { op: 'monsterTurn', fight: 1 });
    assertLive(st, tag);
    return settle(st, tag);
}

// ---------------------------------------------------------------------------------------------
// 1. Static audit of the engine: the monster's controller is never asked for a decision by name.
// ---------------------------------------------------------------------------------------------
test('движок не строит запрос из контролёра напрямую: место всегда вычисляется с оглядкой на одиночную игру', () => {
    const dir = path.join(ROOT, 'shared/engine');
    const bad = [];
    for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.mjs'))) {
        const src = fs.readFileSync(path.join(dir, f), 'utf8');
        // `ask(state, { … seat: f.chooser … })` would put the prompt nowhere in a solo game.
        for (const m of src.matchAll(/ask\(\s*[\w.]+\s*,\s*\{[\s\S]{0,900}?\}\s*\)/g)) {
            const seat = m[0].match(/seat:\s*([^,}]+)/);
            if (seat && /\b(f\.)?(chooser|controller)\b/.test(seat[1])) bad.push(`${f}: seat: ${seat[1].trim()}`);
        }
        // Reading the controlling player directly must stay behind the same guard.
        for (const m of src.matchAll(/state\.players\[[^\]]*\b(chooser|controller)\b[^\]]*\]/g)) {
            const line = src.slice(0, m.index).split('\n').pop();
            if (!/chooser == null|solo/.test(line)) bad.push(`${f}: ${line.trim()}`);
        }
    }
    assert.deepEqual(bad, [], 'запросы к контролёру монстра без проверки одиночной игры');
    // The two cards the printed rules give a controller are the only monster-side decisions left.
    const vuln = fs.readFileSync(path.join(ROOT, 'shared/engine/vuln.mjs'), 'utf8');
    assert.match(vuln, /state\.solo \|\| f\.chooser == null/, 'Пряха и Тролль решают сами, когда за монстра играет игра');
});

test('печатные тексты и движок сходятся: у каждой способности с контролёром есть автоматика', () => {
    const { rows, problems, decisions } = auditCards();
    assert.deepEqual(problems, [], 'расхождение печатного текста и автоматики движка');
    // The six printed mentions: Туманник (контролирующий не выбирает) + five real decisions.
    assert.deepEqual(rows.map(r => r.id), ['MON-04', 'MON-05', 'MON-11', 'MON-23', 'MON-24', 'MON-30']);
    assert.deepEqual(decisions.map(d => d.id).sort(), ['MON-05', 'MON-11', 'MON-23', 'MON-24', 'MON-30']);
    // Each of them names what the game does instead of waiting for a person.
    for (const d of engineDecisions()) assert.ok(d.auto && d.auto.length > 3, `${d.id}: ${d.where}`);
});

// ---------------------------------------------------------------------------------------------
// 2. Every large card: 120 special attacks and 30 discard abilities at every kind of table.
// ---------------------------------------------------------------------------------------------
test('все большие карты: 120 особых атак и способности сброса разыгрываются за каждым столом', () => {
    assert.equal(ALL_BIG.length, 30, '29 базовых больших карт + Кащей; у Дагона своя проверка');
    for (const mode of Object.keys(MODES)) {
        for (const b of ALL_BIG) {
            for (let n = 1; n <= 4; n++) {
                const tag = `${mode} · ${b.id} атака ${ROMAN[n - 1]}`;
                const st = game(mode);
                const f = fightWith(st, b.id);
                const mark = st.log.length;
                const seen = monsterReveals(st, 'MON-SPECIAL-0' + n, tag);
                const text = st.log.slice(mark).map(l => l.t).join('\n');
                assert.match(text, new RegExp('особая атака ' + ROMAN[n - 1] + ' «' + b.attacks[n - 1].name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${tag}: атака не разыгралась`);
                if (mode === 'solo') assert.deepEqual(seen.filter(x => MONSTER_SIDE.includes(x.split('@')[0])), [], `${tag}: в одиночной игре решение монстра спросили у игрока`);
                void f;
            }
            const tag = `${mode} · ${b.id} способность сброса`;
            const st = game(mode);
            const f = fightWith(st, b.id);
            const mark = st.log.length;
            triggerDiscard(st);
            assertLive(st, tag);
            const seen = settle(st, tag);
            assert.ok(st.log.slice(mark).some(l => l.t.includes(`способность сброса «${b.discard.name}»`)), `${tag}: способность не сработала`);
            if (mode === 'solo') assert.deepEqual(seen.filter(x => MONSTER_SIDE.includes(x.split('@')[0])), [], `${tag}: в одиночной игре решение монстра спросили у игрока`);
            void f;
        }
    }
});

// ---------------------------------------------------------------------------------------------
// 3. The reference case: «Кожа как камень» Тролля.
// ---------------------------------------------------------------------------------------------
/** Trigger the discard ability for real: a vulnerability token or a dimerit bomb may cancel it. */
function triggerDiscard(st) {
    const f = st.fight, p = st.players[0];
    if (f.vt) { f.vt.ignDisc = null; f.vt.ignDiscKey = null; }
    p.bombs = [];
    step(st, { op: 'discAbility', id: 'MON-SPECIAL-01' });
}

/** Two plain combat cards lying in the monster's discard, ready to be put on top of its life pool. */
function seedDiscard(st, f) {
    const ids = (st.atkSet || st.attackDeck).slice(0, 2);
    f.monDiscard.length = 0;
    f.monDiscard.push(...ids);
    assert.equal(ids.length, 2, 'в сбросе монстра две карты');
    return ids;
}
const topOfLife = (f) => f.life[0];

test('Тролль «Кожа как камень»: в одиночной игре карта берётся сама, без запроса', () => {
    const st = game('solo');
    const f = fightWith(st, 'MON-30');
    const ids = seedDiscard(st, f);
    const life = f.life.length, discard = f.monDiscard.length;
    triggerDiscard(st);
    assert.equal(st.prompt, null, 'никого не спрашивают: за монстра играет игра');
    assertLive(st, 'Тролль соло');
    assert.equal(f.life.length, life + 1);
    assert.equal(f.monDiscard.length, discard - 1);
    assert.ok(ids.includes(topOfLife(f)), 'на верх запаса жизни легла карта из сброса монстра');
});

test('Тролль «Кожа как камень»: контролёр-человек выбирает сам, бот и сданное место решают сами', () => {
    // A live controller: the prompt belongs to that other seat and its answer is what happens.
    let st = game('двое живых');
    let f = fightWith(st, 'MON-30');
    let ids = seedDiscard(st, f);
    triggerDiscard(st);
    assert.equal(st.prompt && st.prompt.op, 'vPoolDo');
    assert.equal(st.prompt.seat, 1, 'решает игрок, контролирующий монстра');
    assertLive(st, 'Тролль, живой контролёр');
    ok(apply(st, 1, { t: 'answer', ids: [ids[1]] }));
    assert.equal(topOfLife(f), ids[1]);
    // The same ability with a bot (and with a seat handed to a bot): no prompt at all.
    for (const mode of ['двое, контроль у бота', 'двое, контроль сдан боту']) {
        st = game(mode);
        f = fightWith(st, 'MON-30');
        ids = seedDiscard(st, f);
        triggerDiscard(st);
        assert.equal(st.prompt, null, `${mode}: стол не ждёт хода`);
        assert.ok(ids.includes(topOfLife(f)), `${mode}: карта выбрана сама`);
    }
});

// ---------------------------------------------------------------------------------------------
// 4. The other two controller decisions: «Всевидящая» Пряхи and the type of attack after the reveal.
// ---------------------------------------------------------------------------------------------
test('Пряха «Всевидящая»: одиночная игра — самая дешёвая карта, контролёр — по запросу', () => {
    // Big card MON-23 (Пряха), discard ability «Всевидящая»: only the cheapest cards may be taken.
    let st = game('solo');
    fightWith(st, 'MON-23');
    let p = st.players[0];
    const minCost = Math.min(...p.hand.map(x => CARDS[x].cost || 0));
    const cheap = p.hand.filter(id => (CARDS[id].cost || 0) === minCost);
    triggerDiscard(st);
    if (st.prompt) {
        assert.equal(st.prompt.seat, 0, 'в одиночной игре решает сам игрок');
        assert.deepEqual(st.prompt.ids.slice().sort(), cheap.slice().sort(), 'выбрать можно только карту с наименьшей стоимостью');
        ok(apply(st, 0, { t: 'answer', ids: [st.prompt.ids[0]] }));
    }
    const s2 = game('двое живых');
    fightWith(s2, 'MON-23');
    const q = s2.players[0];
    const min2 = Math.min(...q.hand.map(x => CARDS[x].cost || 0));
    const cheap2 = q.hand.filter(id => (CARDS[id].cost || 0) === min2);
    triggerDiscard(s2);
    if (s2.prompt) {
        assert.equal(s2.prompt.seat, 1, 'решает контролёр монстра');
        assert.deepEqual(s2.prompt.ids.slice().sort(), cheap2.slice().sort());
        assertLive(s2, 'Пряха, живой контролёр');
        ok(apply(s2, 1, { t: 'answer', ids: [s2.prompt.ids[0]] }));
    }
    for (const mode of ['двое, контроль у бота', 'двое, контроль сдан боту']) {
        const s3 = game(mode);
        fightWith(s3, 'MON-23');
        triggerDiscard(s3);
        assert.equal(s3.prompt, null, `${mode}: карту выбрали за контролёра`);
    }
});

test('тип атаки после открытия карты: соло решает сам, живой контролёр — по запросу', () => {
    // «Подземные ходы» Гнезда накеров: the next monster turn picks the type after the reveal.
    let st = game('solo');
    let f = fightWith(st, 'MON-05');
    triggerDiscard(st);
    settle(st, 'Гнездо накеров соло');
    assert.ok(f.nextM && f.nextM.chooseType, 'способность сброса назначила выбор типа');
    const mark = st.log.length;
    f.life.unshift('MON-ATK-01'); f.stage = 'busy';
    step(st, { op: 'monsterTurn', fight: 1 });
    assert.equal(st.prompt, null, 'соло: тип выбран сам, по урону');
    assertLive(st, 'Гнездо накеров соло');
    assert.match(st.log.slice(mark).map(l => l.t).join('\n'), /Тип атаки выбирается после открытия карты/);
    settle(st, 'Гнездо накеров соло');

    st = game('двое живых');
    f = fightWith(st, 'MON-05');
    triggerDiscard(st);
    settle(st, 'Гнездо накеров, двое');
    f.life.unshift('MON-ATK-02'); f.stage = 'busy';
    step(st, { op: 'monsterTurn', fight: 1 });
    assert.equal(st.prompt && st.prompt.op, 'lateTypeChosen');
    assert.equal(st.prompt.seat, 1, 'решает контролёр монстра');
    assertLive(st, 'Гнездо накеров, живой контролёр');
    ok(apply(st, 1, { t: 'answer', choice: 'bite' }));
    assert.equal(st.fight.lastAttack.type, 'bite', 'монстр атакует так, как выбрал контролёр');

    // Туманник's own printed rule: the first monster turn is never a choice, whoever controls it.
    for (const mode of ['solo', 'двое живых', 'трое живых']) {
        const s2 = game(mode);
        const f2 = fightWith(s2, 'MON-04');
        f2.nextM = null; f2.mTurns = 0; f2.turn = null;
        f2.life.unshift('MON-ATK-01'); f2.stage = 'busy';
        step(s2, { op: 'monsterTurn', fight: 1 });
        assert.match(s2.log.map(l => l.t).join('\n'), /Туманник: применяется атака/, `${mode}: способность Туманника решена игрой`);
        settle(s2, `Туманник ${mode}`);
    }
});

// ---------------------------------------------------------------------------------------------
// 5. Dagon (Skellige) — his own large side, in solo and at a real table.
// ---------------------------------------------------------------------------------------------
test('Дагон: способность первого хода, способность сброса и 4 особые атаки играются без ожидания', () => {
    for (const mode of ['solo', 'двое живых', 'двое, контроль у бота']) {
        for (let n = 1; n <= 4; n++) {
            const tag = `Дагон ${mode} атака ${ROMAN[n - 1]}`;
            const st = game(mode, { exp: ['skellige', 'trail', 'trail:vuln'] });
            st.sk.track = TRACK_TOP;
            const p = st.players[0];
            const port = st.sk.ships[0];
            p.loc = port; st.turn.moved = false;
            for (const t of ['water', 'forest', 'mountain']) {
                const id = Object.values(CARDS).find(c => c.terrain === t && !c.starter && !p.hand.includes(c.id)).id;
                p.hand.push(id);
            }
            const sail = sailMoves(st, p).find(m => m.to === DAGON_LOC);
            assert.ok(sail, `${mode}: есть морской путь в локацию Дагона`);
            ok(apply(st, 0, { t: 'move', to: DAGON_LOC, cards: [p.hand[p.hand.length - 1]] }));
            settle(st, tag, { until: () => st.fight && st.fight.stage === 'witcher' });
            assert.ok(st.fight && st.fight.mon === 'DAGON', `${tag}: битва с Дагоном`);
            const mark = st.log.length;
            monsterReveals(st, 'MON-SPECIAL-0' + n, tag);
            assert.match(st.log.slice(mark).map(l => l.t).join('\n'), new RegExp('особая атака ' + ROMAN[n - 1]), `${tag}: атака не разыгралась`);
            if (mode === 'solo') assert.equal(pending(st).some(pr => MONSTER_SIDE.includes(pr.op)), false, `${tag}: спросили решение монстра`);
        }
        const tag = `Дагон ${mode} способность сброса`;
        const st = game(mode, { exp: ['skellige', 'trail', 'trail:vuln'] });
        st.sk.track = TRACK_TOP;
        const p = st.players[0];
        p.loc = st.sk.ships[0]; st.turn.moved = false;
        for (const t of ['water', 'forest', 'mountain']) p.hand.push(Object.values(CARDS).find(c => c.terrain === t && !c.starter && !p.hand.includes(c.id)).id);
        ok(apply(st, 0, { t: 'move', to: DAGON_LOC, cards: [p.hand[p.hand.length - 1]] }));
        settle(st, tag, { until: () => st.fight && st.fight.stage === 'witcher' });
        const mark = st.log.length;
        triggerDiscard(st);
        assertLive(st, tag);
        settle(st, tag);
        assert.match(st.log.slice(mark).map(l => l.t).join('\n'), /способность сброса «Призыв водяных»/, `${tag}: способность не сработала`);
    }
});

// ---------------------------------------------------------------------------------------------
// 6. Legendary monsters: their ability and 4 special attacks, solo and at a table.
// ---------------------------------------------------------------------------------------------
test('легендарные монстры: способность и 4 особые атаки каждого разыгрываются сами', () => {
    const ids = Object.keys(LEGEND).filter(id => id !== 'TUT-VAMPIRE');
    assert.equal(ids.length, 8);
    for (const mode of ['solo', 'двое живых']) {
        for (const id of ids) {
            for (let n = 1; n <= 4; n++) {
                const tag = `легендарный ${id} ${mode} атака ${ROMAN[n - 1]}`;
                const st = game(mode, { exp: ['legendary', 'legendary:mon:' + LEGEND[id].key] });
                assert.ok(st.legend && st.legend.mon === id, `${tag}: легендарный монстр выбран`);
                const p = st.players[0];
                p.loc = st.legend.loc; st.turn.moved = true;
                for (const s of st.slots) if (s.token === st.legend.loc) s.mon = null;
                p.ruins = Object.keys(st.legend.ruins).slice(0, 2);
                ok(apply(st, 0, { t: 'legend' }));
                settle(st, tag, { until: () => st.fight && st.fight.stage === 'witcher' });
                const f = st.fight;
                assert.ok(f && f.legend, `${tag}: битва началась`);
                const mark = st.log.length;
                f.turn = 'monster'; f.mTurns = 1; f.stage = 'busy';
                f.lastAttack = { id: 'x', type: 'special', n };
                step(st, { op: 'spAttack', fight: 1, n });
                assertLive(st, tag);
                settle(st, tag);
                assert.match(st.log.slice(mark).map(l => l.t).join('\n'), new RegExp('особая атака ' + ROMAN[n - 1]), `${tag}: атака не разыгралась`);
                if (mode === 'solo') assert.equal(pending(st).some(pr => MONSTER_SIDE.includes(pr.op)), false, `${tag}: спросили решение монстра`);
            }
        }
    }
});

// ---------------------------------------------------------------------------------------------
// 7. The net under everything: bot games of every expansion never freeze and never ask the void.
// ---------------------------------------------------------------------------------------------
test('партии ботов всех дополнений: каждый запрос адресован живому месту и выполним, стол не встаёт', () => {
    const EXPS = [[], ['trail', 'trail:vuln'], ['skellige'], ['mages'], ['legendary', 'legendary:mon:kayran'], TRAIL_ALL];
    let games = 0, seen = { special: 0, discard: 0, vuln: 0 };
    for (const exp of EXPS) {
        for (const players of [1, 2, 3]) {
            const st = createGame({ seed: 3 + players, exp, players: Array.from({ length: players }, (_, i) => ({ name: 'B' + i, school: ['wolf', 'cat', 'bear'][i], bot: 1 })) });
            let n = 0;
            while (st.stage !== 'over' && n < 4000 && st.round < 60) {
                assertLive(st, `боты ${JSON.stringify(exp)} ${players}p шаг ${n}`);
                const seat = actingSeat(st);
                assert.ok(seat != null, `боты ${JSON.stringify(exp)} ${players}p: некому ходить на шаге ${n}`);
                const cmd = botCommand(viewFor(st, seat), { options: options(st, seat) });
                assert.ok(cmd, `боты ${JSON.stringify(exp)} ${players}p: бот молчит на шаге ${n}`);
                ok(apply(st, seat, cmd));
                n++;
            }
            games++;
            const text = st.log.map(l => l.t).join('\n');
            seen.special += (text.match(/особая атака [IV]+ «/g) || []).length;
            seen.discard += (text.match(/способность сброса «/g) || []).length;
            seen.vuln += (text.match(/Уязвимость/g) || []).length;
            assert.ok(normalizeExp(exp).length === exp.length, 'набор дополнений принят');
        }
    }
    assert.equal(games, 18);
    assert.ok(seen.special > 0 && seen.discard > 0, `партии должны были показать особые атаки (${seen.special}) и способности сброса (${seen.discard})`);
});

test('одиночная игра живого игрока: монстра играет игра, а не «контролёр»', () => {
    // The reference case happens exactly here: one real seat, no second player to control the
    // monster. The stand-in for the human answers only the prompts addressed to that single seat.
    const EXPS = [[], ['trail', 'trail:vuln'], ['skellige'], ['mages'], ['legendary', 'legendary:solo:normal'], TRAIL_ALL];
    let fights = 0, monsterTurns = 0;
    for (const exp of EXPS) {
        const st = createGame({ seed: 11, exp, mode: 'custom', players: [{ name: 'Я', school: 'wolf', bot: 0 }] });
        let n = 0;
        while (st.stage !== 'over' && n < 4000 && st.round < 40) {
            assertLive(st, `одиночная ${JSON.stringify(exp)} шаг ${n}`);
            const seat = actingSeat(st);
            assert.equal(seat, 0, `одиночная ${JSON.stringify(exp)}: действие всегда у единственного места (шаг ${n})`);
            const view = viewFor(st, seat);
            fights += view.fight ? 1 : 0;
            monsterTurns += st.log.filter(l => /ход битвы монстра/.test(l.t)).length;
            const cmd = botCommand(view, { options: options(st, seat) });
            assert.ok(cmd, `одиночная ${JSON.stringify(exp)}: у игрока есть ход на шаге ${n}`);
            ok(apply(st, seat, cmd));
            n++;
        }
        assert.ok(n > 20, `одиночная ${JSON.stringify(exp)}: партия действительно шла (${n} шагов)`);
    }
    assert.ok(fights > 0, 'в одиночных партиях были битвы');
    void monsterTurns;
});
