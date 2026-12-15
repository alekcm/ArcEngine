// EU4 V6: Diplomacy — rules/11 §11.1-11.3 (Influence, Marriages, Alliances),
// rules/09a §9.1 (Declare War) and rules/10 (Peace and Truces).
// Every limit of the rule is a count of printed tokens, never a flag.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadScripts } from './browser-scripts.mjs';
import { settleContent } from './eu-content-support.mjs';

const LAYER = ['js/eu/EUData.js', 'js/eu/EUGeography.js', 'js/eu/EURulesData.js', 'js/eu/EUPlayers.js', 'js/eu/EUBudget.js', 'js/eu/EUTrade.js', 'js/eu/EUEffects.js', 'js/eu/EURebels.js', 'js/eu/EUNpr.js', 'js/eu/EUSiege.js',
    'js/eu/EUState.js', 'js/eu/EUBot.js', 'js/eu/EUColonies.js', 'js/eu/EURules.js', 'js/eu/EUView.js'];

function page() {
    const env = loadScripts(LAYER);
    return { env, Data: env.get('EURulesData'), Budget: env.get('EUBudget'),
        Players: env.get('EUPlayers'), State: env.get('EUState'),
        Rules: env.get('EURules'), View: env.get('EUView'), Data0: env.get('EU_DATA') };
}

/** A started party of two Realms in the Action Phase, Turn on seat 0. */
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
    state.turn.round = 1;
    state.turn.seat = 0;
    for (const seat of [0, 1]) {
        state.mats[seat].ducats = 30;
        state.mats[seat].monarch = { adm: 5, dip: 5, mil: 5 };
        state.mats[seat].stability = 0;
        state.mats[seat].prestige = 0;
    }
    state.adjacency = { Castile: ['Aragon'], Aragon: ['Castile'] };
    return state;
}

const turnBack = state => { state.turn.seat = 0; };
function acceptRelation(P, state) {
    const q = state.contentEvent.question;
    assert.equal(q.seat, 1, 'соглашается владелец другого планшета');
    const r = P.Rules.apply(state, { t: 'answerEvent', event: state.contentEvent.id, decision: q.token, reward: 'yes' }, { seat: 1 });
    assert.equal(r.ok, true, r.reason);
    settleContent(P.env, state); // each owner may decline the optional card draw
}

test('дипломатия: влияние — первое за дипломатию, до 2 в область за ход', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    // The setup card already prints Influence in ARAGON ("aragon", 2): the number
    // below is what THIS Turn adds on top of it, never the whole pile.
    const inAragon = () => mat.influence
        .filter(i => String(i.area).toLowerCase() === 'aragon')
        .reduce((n, i) => n + i.value, 0);
    const start = inAragon();
    const dip = mat.monarch.dip;
    const res = P.Rules.apply(state, { t: 'influence', area: 'Aragon', count: 2 }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(mat.monarch.dip, dip - 2, 'оба очка влияния оплачены дипломатией');
    assert.equal(mat.ducats, 30, 'дукаты не тронуты');
    assert.equal(inAragon(), start + 2, 'оба очка легли в ту же область');
    // §11.1: "no Area holds more than 5 Influence, and a single Turn adds at most 2".
    turnBack(state);
    const more = P.Rules.apply(state, { t: 'influence', area: 'Aragon', count: 1 }, { seat: 0 });
    assert.equal(more.ok, true, more.reason);
    assert.equal(inAragon(), start + 3, 'одно очко — это одно очко');
    // Fill the Area to its limit, then it refuses.
    turnBack(state);
    while (inAragon() < P.Data.DIPLO.INFLUENCE_MAX) {
        const fill = P.Rules.apply(state, { t: 'influence', area: 'Aragon', count: 1 }, { seat: 0 });
        assert.equal(fill.ok, true, fill.reason);
        turnBack(state);
    }
    assert.equal(inAragon(), P.Data.DIPLO.INFLUENCE_MAX);
    const over = P.Rules.apply(state, { t: 'influence', area: 'Aragon', count: 1 }, { seat: 0 });
    assert.equal(over.ok, false);
    assert.match(over.reason, /5|влияния/);
    // Reach: an Area with no Town or Influence next to it is out of reach.
    const far = P.Rules.apply(state, { t: 'influence', area: 'SEINE', count: 1 }, { seat: 0 });
    assert.equal(far.ok, false);
    assert.match(far.reason, /досягаемост/);
});


test('дипломатия: влияние можно оплатить дукатами по 3 за жетон', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    P.Rules.apply(state, { t: 'influence', area: 'Aragon', count: 1 }, { seat: 0 });
    turnBack(state);
    const res = P.Rules.apply(state, { t: 'influence', area: 'Aragon', count: 2, ducats: true }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(mat.ducats, 30 - 2 * P.Data.DIPLO.INFLUENCE_DUCATS);
});

test('дипломатия: брак — жетон у обоих, не больше трёх', () => {
    const P = page();
    const state = party(P);
    const res = P.Rules.apply(state, { t: 'royalMarriage', realm: 'france' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.ok(state.contentEvent, 'предложение ждёт согласия, жетоны пока не выданы');
    acceptRelation(P, state);
    assert.equal(state.mats[0].marriages.join(','), 'france');
    assert.equal(state.mats[1].marriages.join(','), 'castile', 'жетон стоит у обеих держав');
    assert.equal(state.mats[0].monarch.dip, 4);
    // The marriage spends the Turn, so the refusal of a second one has to wait
    // for the next Turn — and it is the token, not the clock, that refuses it.
    turnBack(state);
    const again = P.Rules.apply(state, { t: 'royalMarriage', realm: 'france' }, { seat: 0 });
    assert.equal(again.ok, false);
    assert.match(again.reason, /уже/);
    // The printed cabinet limit of three.
    turnBack(state);
    state.mats[0].marriages = ['milan', 'savoy', 'bohemia'];
    state.mats[1].marriages = [];
    const over = P.Rules.apply(state, { t: 'royalMarriage', realm: 'france' }, { seat: 0 });
    assert.equal(over.ok, false);
    assert.match(over.reason, /не больше 3/);
});

test('дипломатия: союз — 1 дипломатия, в войне союза не заключают', () => {
    const P = page();
    const state = party(P);
    const res = P.Rules.apply(state, { t: 'alliance', realm: 'france' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    acceptRelation(P, state);
    // The printed Alliances of France (Scotland, Provence) stand from the start;
    // the new one joins them.
    assert.ok(state.mats[1].alliances.includes('castile'), state.mats[1].alliances.join(','));
    // At War the rules forbid a new Alliance (§11.3).
    turnBack(state);
    state.wars = [{ id: 'war-1', attacker: 'castile', defender: 'france' }];
    state.mats[0].alliances = [];
    state.mats[1].alliances = [];
    const atWar = P.Rules.apply(state, { t: 'alliance', realm: 'france' }, { seat: 0 });
    assert.equal(atWar.ok, false);
    assert.match(atWar.reason, /война/);
});

test('дипломатия: война — 1 военная власть, без повода минус 2 стабильности', () => {
    const P = page();
    const state = party(P);
    const noCasus = P.Rules.apply(state, { t: 'declareWar', realm: 'france' }, { seat: 0 });
    assert.equal(noCasus.ok, true, noCasus.reason);
    assert.equal(state.mats[0].stability, -P.Data.DIPLO.WAR_STABILITY);
    assert.equal(state.mats[0].monarch.mil, 4);
    assert.equal(state.wars.length, 1);
    assert.equal(state.wars[0].attacker, 'castile');
    assert.equal(state.wars[0].defender, 'france');
    // A second War with the same Realm is refused.
    turnBack(state);
    const twice = P.Rules.apply(state, { t: 'declareWar', realm: 'france' }, { seat: 0 });
    assert.equal(twice.ok, false);
    assert.match(twice.reason, /уже идёт/);
});

test('дипломатия: на союзника и на державу под перемирием войну не объявляют', () => {
    const P = page();
    const state = party(P);
    state.mats[0].alliances = ['france'];
    state.mats[1].alliances = ['castile'];
    const ally = P.Rules.apply(state, { t: 'declareWar', realm: 'france' }, { seat: 0 });
    assert.equal(ally.ok, false);
    assert.match(ally.reason, /союзник/);
    // With a Truce the rules close the War entirely (§10.4).
    state.mats[0].alliances = [];
    state.mats[1].alliances = [];
    state.truces = [{ a: 'castile', b: 'france', untilRound: 2 }];
    const truce = P.Rules.apply(state, { t: 'declareWar', realm: 'france' }, { seat: 0 });
    assert.equal(truce.ok, false);
    assert.match(truce.reason, /перемирие/);
    // The Truce only holds while its Round has come.
    state.truces[0].untilRound = 1;
    state.turn.round = 3;
    const later = P.Rules.apply(state, { t: 'declareWar', realm: 'france' }, { seat: 0 });
    assert.equal(later.ok, true, later.reason);
});

test('дипломатия: брак даёт ещё минус стабильность за войну', () => {
    const P = page();
    const state = party(P);
    state.mats[0].marriages = ['france'];
    const res = P.Rules.apply(state, { t: 'declareWar', realm: 'france', casus: true }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    // A Casus Belli saves the 2, but the Marriage still costs 1 (§9.1).
    assert.equal(state.mats[0].stability, -P.Data.DIPLO.WAR_MARRIAGE_STABILITY);
});

test('дипломатия: победитель ставит условия, проигравший платит престижем', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'declareWar', realm: 'france', casus: true }, { seat: 0 });
    // No enemy Units alone gives Partial Victory; Total also requires all de jure land.
    state.mats[1].armies = [];
    state.mats[0].armies = [{ id: 'a', where: 'Castile', units: [{ type: 'infantry', count: 2, mercenary: false }] }];
    const winner = P.Rules.warVictory(state, state.wars[0]);
    assert.equal(winner.winner, 'castile');
    assert.equal(winner.kind, 'partial');
    const town = state.mats[1].towns.find(t => t.name === 'Toulouse');
    town.occupiedBy = { seat: 0, realm: 'castile', size: town.size };
    state.mats[0].occupied = [{ name: town.name, owner: 'france', size: town.size }];
    // Since V12 a Peace names its Term (§10 "only 1 Peace Term may be chosen"):
    // a bare peace with no Term is a White Peace, and that costs both sides 1.
    state.turn.phase = 'peace'; state.turn.step = 'D';
    const unnamed = P.Rules.apply(state, { t: 'peace', realm: 'france' }, { seat: 0 });
    assert.equal(unnamed.ok, true, unnamed.reason);
    assert.equal(unnamed.result.log.data.terms, 'white');
    assert.equal(state.mats[0].prestige, -P.Data.DIPLO.WHITE_PRESTIGE);
    assert.equal(state.mats[1].prestige, -P.Data.DIPLO.WHITE_PRESTIGE);
    assert.equal(state.wars.length, 0, 'война закончилась');
    assert.equal(state.truces.length, 1, 'поставлено перемирие');
});

test('дипломатия: победитель называет условие войны, и оно исполняется', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'declareWar', realm: 'france', casus: true }, { seat: 0 });
    state.mats[1].armies = [];
    state.mats[0].armies = [{ id: 'a', where: 'Castile', units: [{ type: 'infantry', count: 2, mercenary: false }] }];
    assert.equal(P.Rules.warVictory(state, state.wars[0]).kind, 'partial');
    const occupied = state.mats[1].towns.find(t => t.name === 'Toulouse');
    occupied.occupiedBy = { seat: 0, realm: 'castile', size: occupied.size };
    state.mats[0].occupied = [{ name: occupied.name, owner: 'france', size: occupied.size }];
    // Humiliation asks for the Loser's Capital (§10 terms) — a Term with its own
    // requirement is refused without it, and the refusal says which.
    state.turn.phase = 'peace'; state.turn.step = 'D';
    const without = P.Rules.apply(state, { t: 'peace', realm: 'france', term: 'humiliation' }, { seat: 0 });
    assert.equal(without.ok, false);
    assert.match(without.reason, /столицу/);
    // "Keep Current Board State" needs no Capital: it is a Term of a Partial
    // Victory that returns nothing but leaves the board as it stands.
    state.turn.phase = 'peace'; state.turn.step = 'D';
    const res = P.Rules.apply(state, { t: 'peace', realm: 'france', term: 'board' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(state.contentEvent.question.seat, 1, 'проигравший сам решает о Claim');
    settleContent(P.env, state);
    assert.equal(state.log.findLast(l => l.kind === 'peace').data.terms, 'board');
    assert.equal(state.wars.length, 0, 'война закончилась');
});

test('дипломатия: без победителя белый мир требует согласия противника', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'declareWar', realm: 'france', casus: true }, { seat: 0 });
    // Two equal armies: no victor yet.
    state.mats[0].armies = [{ id: 'a', where: 'Castile', units: [{ type: 'infantry', count: 2, mercenary: false }] }];
    state.mats[1].armies = [{ id: 'b', where: 'SEINE', units: [{ type: 'infantry', count: 2, mercenary: false }] }];
    assert.equal(P.Rules.warVictory(state, state.wars[0]).kind, 'inconclusive');
    const town = state.mats[1].towns.find(t => t.name === 'Toulouse');
    town.occupiedBy = { seat: 0, realm: 'castile', size: town.size };
    state.mats[0].occupied = [{ name: town.name, owner: 'france', size: town.size }];
    state.turn.phase = 'peace'; state.turn.step = 'D';
    const terms = P.Rules.apply(state, { t: 'peace', realm: 'france', term: 'humiliation' }, { seat: 0 });
    assert.equal(terms.ok, false);
    assert.match(terms.reason, /победител/);
    state.turn.phase = 'peace'; state.turn.step = 'D';
    const white = P.Rules.apply(state, { t: 'peace', realm: 'france', white: true }, { seat: 0 });
    assert.equal(white.ok, true, white.reason);
    assert.equal(state.wars.length, 1, 'предложение не завершает войну');
    const accepted = P.Rules.apply(state, { t: 'answerEvent', event: state.contentEvent.id, decision: state.contentEvent.question.token, reward: 'yes' }, { seat: 1 });
    assert.equal(accepted.ok, true, accepted.reason);
    assert.equal(accepted.result.log.data.terms, 'white');
    // §10 terms, "White Peace": "Any PRs involved lose 1 Prestige each."
    assert.equal(state.mats[0].prestige, -P.Data.DIPLO.WHITE_PRESTIGE, 'белый мир стоит престижа');
});

test('дипломатия: сдача отдаёт победу и престиж даже без перевеса', () => {
    const P = page();
    const state = party(P);
    P.Rules.apply(state, { t: 'declareWar', realm: 'france', casus: true }, { seat: 0 });
    state.mats[0].armies = [{ id: 'a', where: 'Castile', units: [{ type: 'infantry', count: 1, mercenary: false }] }];
    // France has five times the troops, yet France is the one who gives up: a
    // player may Surrender even when the Enemy has not met any victory terms.
    state.mats[1].armies = [{ id: 'b', where: 'SEINE', units: [{ type: 'infantry', count: 5, mercenary: false }] }];
    assert.equal(P.Rules.warVictory(state, state.wars[0]).kind, 'partial');
    const give = P.Rules.apply(state, { t: 'surrender', realm: 'castile' }, { seat: 1 });
    assert.equal(give.ok, true, give.reason);
    assert.equal(P.Rules.warVictory(state, state.wars[0]).winner, 'castile');
    assert.equal(state.mats[1].prestige, -P.Data.DIPLO.SURRENDER_PRESTIGE);
    // The Victor may now set terms.
    const town = state.mats[1].towns.find(t => t.name === 'Toulouse');
    town.occupiedBy = { seat: 0, realm: 'castile', size: town.size };
    state.mats[0].occupied = [{ name: town.name, owner: 'france', size: town.size }];
    state.turn.phase = 'peace'; state.turn.step = 'D';
    const res = P.Rules.apply(state, { t: 'peace', realm: 'france', term: 'humiliation' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    assert.equal(res.result.log.data.terms, 'humiliation', 'сдача позволяет частичные условия');
});

test('дипломатия: войны и перемирия видны обеим сторонам, счётчик — тайна', () => {
    const P = page();
    const state = party(P);
    state.mats[0].armies = [{ id: 'a', where: 'Castile', units: [{ type: 'infantry', count: 2, mercenary: false }] }];
    state.mats[1].armies = [{ id: 'b', where: 'SEINE', units: [{ type: 'infantry', count: 2, mercenary: false }] }];
    P.Rules.apply(state, { t: 'declareWar', realm: 'france', casus: true }, { seat: 0 });
    const view = P.View.build(state, 1);
    assert.equal(view.wars.length, 1);
    assert.equal(view.diplo.wars[0].defender, 'france');
    assert.equal(view.diplo.wars[0].victory.kind, 'inconclusive');
    assert.equal(view.diplo.marriages.length, 0);
    assert.equal(view.diplo.maxMarriages, P.Data.DIPLO.MARRIAGES);
    assert.equal(view.diplo.influenceMax, P.Data.DIPLO.INFLUENCE_MAX);
    assert.equal(view.warSeq, undefined, 'счётчик войн не покидает сервер');
    for (const name of ['influence', 'royalMarriage', 'alliance', 'declareWar', 'surrender', 'peace']) {
        assert.ok(view.actions.includes(name), name);
    }
});
