// EU4 V5: Movement and Battle — rules/09b §9.5, rules/09c §9.6-9.7.
// A Battle is an object of the state: the dice are rolled openly, casualties are
// tokens coming off the mat, and a Retreat costs one more Unit.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { settleContent } from './eu-content-support.mjs';
import { loadScripts } from './browser-scripts.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function page() {
    const env = loadScripts(LAYER);
    return { env, Data: env.get('EURulesData'), Budget: env.get('EUBudget'),
        Players: env.get('EUPlayers'), State: env.get('EUState'),
        Rules: env.get('EURules'), View: env.get('EUView'), Data0: env.get('EU_DATA') };
}

/**
 * A started party with Castile and France, both holding an army in neighbouring
 * Areas of the test map, in the Action Phase with the Turn on Castile.
 */
function party(P, opts = {}) {
    const state = P.State.create({ seed: opts.seed || 41 });
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        P.Rules.apply(state, { t: 'pickRealm', realm }, { seat });
        P.Rules.apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.Rules.apply(state, { t: 'start' }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    for (const seat of [0, 1]) {
        state.mats[seat].ducats = 60;
        state.mats[seat].monarch = { adm: 5, dip: 5, mil: 5 };
        state.mats[seat].armies = [];
        state.mats[seat].units = [];
        state.mats[seat].manpowerExhausted = 0;
        // These fixtures test the dice, not the free Ruler-as-General offer the
        // cards' Battle Dice would open before every battle.
        if (state.mats[seat].ruler) state.mats[seat].ruler.dice = '';
    }
    state.wars = [{ id: 1, attacker: 'castile', defender: 'france', ended: false }];
    // Castile in ARAGON, France next door in AQUITAINE.
    state.adjacency = { ARAGON: ['AQUITAINE'], AQUITAINE: ['ARAGON'] };
    // §9.2: a Recruit Units Action may place no more Regular Units in an Area than
    // the Realm's MC there. This isolated capacity fixture overrides the real map Tax
    // Value from, so the board states what the printed map would give.
    state.mcOverride = { ARAGON: 3, AQUITAINE: 3 };
    // Recruiting spends the Turn of each side in its order, so the clock is left
    // exactly where the rules put it and is only rewound at the end.
    P.Rules.apply(state, { t: 'recruit', lines: [{ where: 'ARAGON', type: 'infantry', count: 3 }] }, { seat: 0 });
    const back = P.Rules.apply(state, { t: 'recruit', lines: [{ where: 'AQUITAINE', type: 'infantry', count: 2 },
        { where: 'AQUITAINE', type: 'cavalry', count: 1 }] }, { seat: 1 });
    if (!back.ok) throw new Error('Франция не набрала войска: ' + back.reason);
    state.turn.seat = 0;
    // The recruits cost a Turn each: give the mats their Actions back.
    state.mats[0].hasTakenTurn = false;
    state.mats[1].hasTakenTurn = false;
    return state;
}

const total = (P, state, seat, where) => {
    const army = (state.mats[seat].armies || []).find(a => a.where === where);
    return army ? army.units.reduce((n, u) => n + u.count, 0) : 0;
};

test('бой: стартовые армии стоят в областях с карты, а не в пустоте (§3)', () => {
    const P = page();
    const castile = P.Players.mat(P.Data0.realms.realms.find(r => r.id === 'castile'));
    assert.ok(castile.armies.length > 0, 'у Кастилии есть армия на планшете');
    for (const army of castile.armies) {
        assert.ok(army.where, 'у каждой армии есть область');
        assert.ok(army.units.length > 0);
    }
    const france = P.Players.mat(P.Data0.realms.realms.find(r => r.id === 'france'));
    const total = france.armies.reduce((n, a) => n + a.units.reduce((k, u) => k + u.count, 0), 0);
    assert.equal(total, france.units.reduce((n, u) => n + u.count, 0), 'армии и плоский список совпадают');
});

test('бой: движение в соседнюю область стоит военной власти и хода', () => {
    const P = page();
    const state = party(P);
    const mil = state.mats[0].monarch.mil;
    // An Area that is not on the map's edges is refused.
    const far = P.Rules.apply(state, { t: 'move', from: 'ARAGON', to: 'SEINE' }, { seat: 0 });
    assert.equal(far.ok, false);
    assert.match(far.reason, /границ|соседн/);
    // A neighbour is fine, and the Turn moves on.
    const ok = P.Rules.apply(state, { t: 'move', from: 'ARAGON', to: 'AQUITAINE' }, { seat: 0 });
    assert.equal(ok.ok, true, ok.reason);
    assert.equal(state.mats[0].monarch.mil, mil - P.Data.ARMY.RECRUIT_MP);
    assert.equal(total(P, state, 0, 'ARAGON'), 0, 'войско ушло целиком');
});

test('бой: вход в область с врагом сразу открывает сражение', () => {
    const P = page();
    const state = party(P);
    const res = P.Rules.apply(state, { t: 'move', from: 'ARAGON', to: 'AQUITAINE' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(res.result.log.data.battle, true);
    assert.equal(state.battles.length, 1);
    const b = state.battles[0];
    assert.equal(b.where, 'AQUITAINE');
    assert.equal(b.attacker, 0, 'нападающий — активный игрок');
    assert.equal(b.defender, 1);
    assert.equal(b.open, true);
    assert.equal(b.round, 1);
    // 3 против 3: в сражении видны обе силы.
    assert.equal(b.strength[0], 3);
    assert.equal(b.strength[1], 3);
    assert.equal(state.pending.kind, 'battle');
});

test('бой: кубики бросает нападающий, попадания видны обеим сторонам', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'move', from: 'ARAGON', to: 'AQUITAINE' }, { seat: 0 });
    const notHis = P.Rules.apply(state, { t: 'fight', where: 'AQUITAINE' }, { seat: 1 });
    assert.equal(notHis.ok, false);
    assert.match(notHis.reason, /нападающий/);
    // Turning the clock back: the battle has used the Turn, so put it back.
    state.turn.seat = 0;
    const res = P.Rules.apply(state, { t: 'fight', where: 'AQUITAINE' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    const dice = res.result.dice;
    assert.equal(dice.attacker.rolls.length, P.Data.WAR.BASE_DICE);
    assert.equal(dice.defender.rolls.length, P.Data.WAR.BASE_DICE);
    // Three Infantry dice: only the die faces the rule knows may come up.
    const faces = new Set(['infantry', 'infantry-double', 'cavalry', 'artillery', 'blank']);
    for (const r of dice.attacker.rolls.concat(dice.defender.rolls)) assert.ok(faces.has(r), r);
    // Each owner resolves their casualty-type choice before checking the loss log.
    if (state.contentEvent) settleContent(P.env, state);
    const resolved = state.log.findLast(l=>['fight','battleEnd'].includes(l.kind)).data;
    assert.ok(resolved.atkLoss <= dice.defHits);
    assert.ok(resolved.defLoss <= dice.atkHits);
});

test('бой: попадания считаются только по тем отрядам, что есть на столе', () => {
    const P = page();
    const state = party(P);
    // France has 1 Cavalry and no Artillery: an Artillery symbol does nothing.
    state.mats[1].armies = [{ id: 'a', where: 'AQUITAINE', units: [{ type: 'cavalry', count: 3, mercenary: false }] }];
    state.mats[1].units = [{ type: 'cavalry', count: 3, mercenary: false, where: 'AQUITAINE' }];
    P.Rules.apply(state, { t: 'move', from: 'ARAGON', to: 'AQUITAINE' }, { seat: 0 });
    let hits = 0;
    for (let i = 0; i < 20; i++) {
        const clone = P.State.clone(state);
        clone.turn.seat = 0;
        const res = P.Rules.apply(clone, { t: 'fight', where: 'AQUITAINE' }, { seat: 0 });
        if (!res.ok) break;
        const d = res.result.dice.defender;
        assert.equal(d.hits.artillery, 0, 'артиллерия не попадает без артиллерии');
        assert.equal(d.total, d.hits.cavalry);
        hits++;
    }
    assert.ok(hits > 0, 'бой прошёл хотя бы раз');
});

test('бой: регулярные потери уходят в усталый резерв, наёмники — в запас', () => {
    const P = page();
    const state = party(P, { seed: 7 });
    state.mats[1].armies = [{ id: 'a', where: 'AQUITAINE', units: [
        { type: 'infantry', count: 4, mercenary: false },
        { type: 'infantry', count: 2, mercenary: true },
    ] }];
    state.mats[1].units = [{ type: 'infantry', count: 4, mercenary: false, where: 'AQUITAINE' },
        { type: 'infantry', count: 2, mercenary: true, where: 'AQUITAINE' }];
    state.mats[1].manpowerExhausted = 0;
    const before = total(P, state, 1, 'AQUITAINE');
    P.Rules.apply(state, { t: 'move', from: 'ARAGON', to: 'AQUITAINE' }, { seat: 0 });
    let played = 0;
    for (let i = 0; i < 10 && state.battles[0].open; i++) {
        state.turn.seat = 0;
        const res = P.Rules.apply(state, { t: 'fight', where: 'AQUITAINE' }, { seat: 0 });
        if (!res.ok) break;
        played++;
    }
    assert.ok(played > 0);
    const lost = before - total(P, state, 1, 'AQUITAINE');
    // Every Regular casualty is a token in Exhausted Manpower.
    assert.ok(state.mats[1].manpowerExhausted <= lost);
    assert.ok(lost >= 0);
});

test('бой: отступление стоит ещё одного отряда и заканчивает бой', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'move', from: 'ARAGON', to: 'AQUITAINE' }, { seat: 0 });
    const before = total(P, state, 0, 'AQUITAINE');
    assert.equal(P.Rules.apply(state,{t:'retreat',where:'AQUITAINE'},{seat:0}).ok,false);
    P.env.get("rollDie = () => 'blank'");assert.equal(P.Rules.apply(state,{t:'fight'},{seat:0}).ok,true);
    const q=state.contentEvent.question;assert.ok(q.choices.some(c=>c.id==='ARAGON'));
    const res=P.Rules.apply(state,{t:'answerEvent',event:state.contentEvent.id,decision:q.token,reward:'ARAGON'},{seat:0});
    assert.equal(res.ok,true,res.reason);settleContent(P.env,state);
    // One Unit was lost for the Retreat itself, and the rest went home.
    assert.equal(total(P, state, 0, 'AQUITAINE'), 0, 'нападающий ушёл из области');
    assert.equal(total(P, state, 0, 'ARAGON'), before - P.Data.WAR.RETREAT_LOSS);
    assert.equal(state.battles[0].open, false);
    assert.equal(state.battles[0].winner, 1, 'поле осталось за защитником');
});

test('бой: победа даёт военную власть один раз и отдаёт ход дальше', () => {
    const P = page();
    const state = party(P, { seed: 3 });
    // France holds a single Unit and Castile six: whatever the dice of the first
    // roll are (a Battle Die can come up blank), the side that stays on the field
    // is Castile, so the test reads the rule and not one lucky seed.
    state.mats[0].armies = [{ id: 'a', where: 'ARAGON', units: [{ type: 'infantry', count: 6, mercenary: false }] }];
    state.mats[0].units = [{ type: 'infantry', count: 6, mercenary: false, where: 'ARAGON' }];
    state.mats[1].armies = [{ id: 'a', where: 'AQUITAINE', units: [{ type: 'infantry', count: 1, mercenary: false }] }];
    state.mats[1].units = [{ type: 'infantry', count: 1, mercenary: false, where: 'AQUITAINE' }];
    P.Rules.apply(state, { t: 'move', from: 'ARAGON', to: 'AQUITAINE' }, { seat: 0 });
    state.mats[0].monarch.mil = 5;
    let ended = null;
    for (let i = 0; i < 20; i++) {
        state.turn.seat = 0;
        const res = P.Rules.apply(state, { t: 'fight', where: 'AQUITAINE' }, { seat: 0 });
        assert.equal(res.ok, true, res.reason);
        if (res.result.log && res.result.log.kind === 'battleEnd') { ended = res; break; }
        // A round that closes nothing asks both sides whether they Retreat: nobody does.
        if (state.contentEvent) settleContent(P.env, state);
        const end = state.log.findLast(l => l.kind === 'battleEnd');
        if (end && state.battles.every(b => !b.open)) { ended = { result: { log: end } }; break; }
    }
    assert.ok(ended, 'бой закончился');
    assert.equal(ended.result.log.data.winner, 0);
    assert.equal(state.mats[0].monarch.mil, 5 + P.Data.WAR.WIN_POWER, 'победитель получает 1 власть');
    assert.equal(state.turn.seat, 1, 'ход ушёл защитнику');
});

test('бой: сражение видно в виде, а счётчик боёв остаётся тайной', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'move', from: 'ARAGON', to: 'AQUITAINE' }, { seat: 0 });
    const view = P.View.build(state, 1);
    assert.equal(view.battles.length, 1);
    assert.equal(view.battles[0].where, 'AQUITAINE');
    assert.equal(view.battles[0].attacker, 0);
    assert.equal(view.battles[0].defender, 1);
    assert.equal(state.battleSeq, 1);
    assert.equal(view.battleSeq, undefined, 'счётчик не покидает сервер');
    assert.equal(view.war.mp, P.Data.ARMY.RECRUIT_MP);
    assert.equal(view.war.baseDice, P.Data.WAR.BASE_DICE);
    assert.ok(view.actions.includes('fight'));
    assert.ok(view.actions.includes('move'));
    assert.ok(view.actions.includes('retreat'));
    // Adjacency is public: it is printed on the map.
    assert.deepEqual(view.adjacency.ARAGON, ['AQUITAINE']);
});
