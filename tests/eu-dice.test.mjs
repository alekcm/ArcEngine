// EU4 V5: Movement and Battle — rules/09b §9.5, rules/09c §9.6-9.7.
// A Battle is an object of the state: the dice are rolled openly, casualties are
// tokens coming off the mat, and a Retreat costs one more Unit.
import assert from 'node:assert/strict';
import { test } from 'node:test';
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
        // The dice are the subject here, not the free Ruler-as-General offer.
        if (state.mats[seat].ruler) state.mats[seat].ruler.dice = '';
    }
    state.wars = [{ id: 1, attacker: 'castile', defender: 'france', ended: false }];
    // Castile in ARAGON, France next door in AQUITAINE.
    state.adjacency = { ARAGON: ['AQUITAINE'], AQUITAINE: ['ARAGON'] };
    // §9.2: a Recruit Units Action may place no more Regular Units in an Area than
    // the Realm's MC there. This hand-drawn board has no Provinces to read a Tax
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

// The Battle Dice, read from the printed die sheets (EU4/Токены, жетоны и модели):
// Infantry (white), Cavalry (orange) and Artillery (cyan). Each die has six faces.
test('кубы боя: грани каждого вида кубика совпадают с листами', () => {
    const P = page();
    const DIE = P.Data.WAR.DIE;
    // Infantry die: 2 single Infantry, 1 double Infantry, 1 horse, 1 cannon, 1 blank.
    assert.equal(JSON.stringify(DIE.infantry), JSON.stringify({ infantry: 2, infantryDouble: 1, cavalry: 1, artillery: 1, blank: 1 }));
    // Cavalry die: the same two single and one double Infantry, and three horses.
    assert.equal(JSON.stringify(DIE.cavalry), JSON.stringify({ infantry: 2, infantryDouble: 1, cavalry: 3, artillery: 0, blank: 0 }));
    // Artillery die: the same Infantry faces and three cannons.
    assert.equal(JSON.stringify(DIE.artillery), JSON.stringify({ infantry: 2, infantryDouble: 1, cavalry: 0, artillery: 3, blank: 0 }));
    for (const kind of Object.keys(DIE)) {
        const sum = Object.values(DIE[kind]).reduce((n, v) => n + v, 0);
        assert.equal(sum, 6, kind + ' должен иметь 6 граней');
    }
});

test('кубы боя: кубик вида, названного картой, даёт только грани своего вида', () => {
    const P = page();
    for (const seed of [11, 23, 37, 58, 71]) {
        const state = party(P, { seed });
        P.Rules.apply(state, { t: 'move', from: 'ARAGON', to: 'AQUITAINE' }, { seat: 0 });
        state.turn.seat = 0;
        // Two Artillery Dice on top of the three Infantry dice.
        state.battles[0].eventDiceKinds = ['artillery', 'artillery'];
        const res = P.Rules.apply(state, { t: 'fight', where: 'AQUITAINE' }, { seat: 0 });
        assert.equal(res.ok, true, res.reason);
        const rolls = res.result.dice.attacker.rolls;
        assert.equal(rolls.length, P.Data.WAR.BASE_DICE + 2);
        for (const r of rolls.slice(P.Data.WAR.BASE_DICE)) {
            assert.ok(['artillery', 'infantry', 'infantry-double', 'blank'].includes(r), 'артиллерийский кубик дал ' + r);
        }
    }
});

test('кубы боя: кубик кавалерии не даёт артиллерийских граней, и наоборот', () => {
    const P = page();
    let cavalry = 0;
    let artillery = 0;
    for (let seed = 1; seed <= 12; seed++) {
        const state = party(P, { seed });
        P.Rules.apply(state, { t: 'move', from: 'ARAGON', to: 'AQUITAINE' }, { seat: 0 });
        state.turn.seat = 0;
        state.battles[0].eventDiceKinds = ['cavalry', 'cavalry', 'cavalry'];
        const res = P.Rules.apply(state, { t: 'fight', where: 'AQUITAINE' }, { seat: 0 });
        assert.equal(res.ok, true, res.reason);
        const extra = res.result.dice.attacker.rolls.slice(P.Data.WAR.BASE_DICE);
        for (const r of extra) {
            assert.notEqual(r, 'artillery', 'кавалерийский кубик не может дать пушку');
            if (r === 'cavalry') cavalry++;
        }
        artillery += res.result.dice.defender.rolls.filter(r => r === 'artillery').length;
    }
    // Three horses in six faces: over 36 cavalry dice a horse comes up often.
    assert.ok(cavalry >= 10, 'конь выпадал слишком редко: ' + cavalry);
    // The defender's Infantry dice do roll artillery faces (the cannon is on the Infantry die).
    assert.ok(artillery >= 1, 'пушка не выпала ни разу');
});

test('кубы боя: генерал с кубами кавалерии бросает кавалерийские кубики', () => {
    const P = page();
    const state = party(P, { seed: 41 });
    state.mats[0].general = { name: 'Генерал', dice: '2 cavalry' };
    P.Rules.apply(state, { t: 'move', from: 'ARAGON', to: 'AQUITAINE' }, { seat: 0 });
    state.turn.seat = 0;
    const res = P.Rules.apply(state, { t: 'fight', where: 'AQUITAINE' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    const rolls = res.result.dice.attacker.rolls;
    assert.equal(rolls.length, P.Data.WAR.BASE_DICE + 2);
    for (const r of rolls.slice(P.Data.WAR.BASE_DICE)) assert.notEqual(r, 'artillery');
});

test('кубы боя: неизвестный вид кубов отклоняется до броска', () => {
    const P = page();
    const state = party(P, { seed: 41 });
    P.Rules.apply(state, { t: 'move', from: 'ARAGON', to: 'AQUITAINE' }, { seat: 0 });
    state.turn.seat = 0;
    const before = JSON.stringify(state.mats[0]);
    const res = P.Rules.apply(state, { t: 'fight', where: 'AQUITAINE', dice: 1, dieKind: 'naval' }, { seat: 0 });
    assert.equal(res.ok, false);
    assert.match(res.reason, /кубов/);
    assert.equal(JSON.stringify(state.mats[0]), before);
});

// The Exploration Die, read from its die sheet (EU4/Токены, жетоны и модели/Без названия.jpg):
// three faces of 1, one of 2, and two hazard faces (a 2 and a 3 with the skull).
test('кубик разведки: грани совпадают с листом (три 1, одна 2, опасные 2 и 3)', () => {
    const P = page();
    const faces = P.Data.COLONIES.DIE_FACES;
    assert.equal(faces.length, 6);
    const key = f => (f.hazard ? 'skull' : 'plain') + f.n;
    const counts = {};
    for (const f of faces) counts[key(f)] = (counts[key(f)] || 0) + 1;
    assert.equal(JSON.stringify(counts), JSON.stringify({ plain1: 3, plain2: 1, skull2: 1, skull3: 1 }));
});
