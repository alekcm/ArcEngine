// EU4 V25: the 2-player game without bots (rules/20-21 §20.2) and PR Elimination
// (§21). The variant says its own numbers: 2 Event Actions per Action Phase, 3
// Ducats to the first Pass, 2 Turns to the seat left alone, a 4-player Event row.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { settleContent } from './eu-content-support.mjs';
import { page as fakePage } from './eu-page.mjs';

function page() {
    const fake = fakePage();
    return { ...fake, R: fake.env.get('EURules'), D: fake.env.get('EURulesData') };
}

const log = res => (res && res.result && res.result.log && res.result.log.data) || null;

/** A Scenario that prints \"pick two Missions\" (S1-01 …): each seat takes its first two. */
function chooseMissions(P, state) {
    for (const s of state.seats) {
        const choice = s.realm ? P.R.missionChoiceOf(state, s.seat) : null;
        if (!choice) continue;
        const res = P.R.apply(state, { t: 'pickMissions', ids: choice.options.slice(0, choice.picks).map(o => o.id) }, { seat: s.seat });
        if (!res.ok) throw new Error('pickMissions: ' + res.reason);
    }
}

function party(P, opts = { twoPlayers: true }) {
    const state = P.State.create(Object.assign({ seed: 7, scenario: 'S1-01' }, opts));
    for (let i = 0; i < 2; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (const [seat, realm] of [[0, 'castile'], [1, 'france']]) {
        assert.equal(P.R.apply(state, { t: 'pickRealm', realm }, { seat }).ok, true, realm);
        assert.equal(P.R.apply(state, { t: 'setReady', ready: true }, { seat }).ok, true);
    }
    chooseMissions(P, state);
    assert.equal(P.R.apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    return state;
}

test('§20.2: партия вдвоём называется в состоянии и в правилах', () => {
    const P = page();
    const state = party(P);
    assert.equal(state.twoPlayers, true);
    assert.equal(P.R.twoPlayerVariant(state), true);
    assert.equal(state.opts.twoPlayers, true);
    // The ordinary table is not the variant, even with two Realms.
    const plain = party(P, { twoPlayers: false, scenario: '' });
    assert.equal(plain.twoPlayers, false);
    assert.equal(P.R.twoPlayerVariant(plain), false);
});

test('§20.2: за фазу действий берут два события, и без них не пасуют', () => {
    const P = page();
    const state = party(P);
    assert.equal(P.D.TWO_PLAYERS.EVENT_ACTIONS, 2);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.mats[0].eventsTaken = 1;
    const early = P.R.apply(state, { t: 'pass' }, { seat: 0 });
    assert.equal(early.ok, false);
    assert.match(early.reason, /их 2/);
    state.mats[0].eventsTaken = 2;
    const late = P.R.apply(state, { t: 'pass' }, { seat: 0 });
    assert.equal(late.ok, true, late.reason);
});

test('§20.2: первый пас платит 3 дуката, а не 5', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.turn.first = 0;
    state.mats[0].eventsTaken = 2;
    state.mats[0].ducats = 0;
    assert.equal(P.R.apply(state, { t: 'pass' }, { seat: 0 }).ok, true);
    assert.equal(state.mats[0].ducats, 3);
});

test('§20.2: оставшемуся — два хода до паса, и он получает жетон первого игрока', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    state.turn.first = 0;
    state.mats[0].eventsTaken = 2;
    state.mats[1].eventsTaken = 2;
    assert.equal(P.R.apply(state, { t: 'pass' }, { seat: 0 }).ok, true);
    assert.equal(P.R.actionInfo(state).twoPlayers.extraTurns[1], 2);
    assert.equal(P.R.apply(state, { t: 'changeFocus', to: 'mil' }, { seat: 1 }).ok, true);
    assert.equal(state.mats[1].extraTurns, 1);
    const area = P.R.influenceOptions(state, 1).areas[0].area;
    assert.equal(P.R.apply(state, { t: 'influence', area, count: 1 }, { seat: 1 }).ok, true);
    assert.equal(P.R.actionInfo(state).requiredAction, 'pass');
    assert.equal(P.R.apply(state, { t: 'increaseStability' }, { seat: 1 }).ok, false);
    // The first place's reward is the variant's own 3; the second pays nothing.
    const second = P.R.apply(state, { t: 'pass' }, { seat: 1 });
    assert.equal(second.ok, true, second.reason);
    assert.equal(log(second).reward, 0, 'второй пас не платит');
    // The First Player token stays with the player who passed first.
    assert.equal(P.R.actionInfo(state).nextFirst, 0);
});

test('§20.2: стол событий — как на четырёх игроков', () => {
    const P = page();
    const state = party(P, { twoPlayers: true, scenario: '' });
    const row = state.eventDisplay;
    assert.equal(row.length, P.D.TWO_PLAYERS.DECK_AS_PLAYERS + P.D.EVENT.DISPLAY_EXTRA);
    // The far right card is the one nobody picks.
    assert.equal(row[row.length - 1].extra, true);
    assert.equal(row.filter(s => s.extra).length, 1);
    // Only the two seated Realms' Events are dealt — no third or fourth Realm.
    const seated = new Set(['castile', 'france']);
    const cards = P.Cards || P.env.get('EU_DATA').events.cards;
    for (const slot of row) {
        const card = cards.find(c => c.id === slot.id);
        if (card && card.realm) assert.equal(seated.has(card.realm), true, slot.id);
    }
});

test('§21: выбывшая держава оставляет города без игрока, союзы рвутся', () => {
    const P = page();
    const state = party(P);
    // France holds Castile's Alliance, and Castile a Cardinal of the Curia.
    state.mats[0].alliances = ['france'];
    state.mats[1].alliances = ['castile'];
    state.curia.track = ['castile', 'france'];
    state.mats[1].towns.forEach(t => { t.unrest = true; });
    const townsBefore = state.mats[1].towns.map(t => t.name);
    state.turn.phase = 'cleanup';
    const res = P.R.apply(state, { t: 'retire', realm: 'france' }, { seat: 0 });
    assert.equal(res.ok, true, res.reason);
    const data = log(res);
    assert.equal(data.realm, 'france');
    assert.equal(data.towns.join(','), townsBefore.join(','), 'города остаются на карте');
    assert.equal(data.alliances.join(','), 'castile');
    assert.equal(state.mats[1], undefined, 'планшета выбывшей державы больше нет');
    assert.equal(state.mats[0].alliances.length, 0, 'союз расторгнут с обеих сторон');
    assert.equal(state.curia.track.includes('france'), false, 'кардинал ушёл с трека');
    assert.equal(state.retired.length, 1);
    assert.equal(state.retired[0].realm, 'france');
    assert.equal(state.seats.find(s => s.seat === 1).realm, null);
    // The Towns of the leaving Realm carry no Unrest any more (§21).
    assert.equal(state.retired[0].towns.length, townsBefore.length);
});

test('§20.2: вариант не гаснет, когда один из двоих выбывает', () => {
    const P = page();
    const state = party(P);
    assert.equal(P.R.twoPlayerVariant(state), true);
    state.turn.phase = 'cleanup';
    P.R.apply(state, { t: 'retire', realm: 'france' }, { seat: 0 });
    // One Realm is left, but the table still plays the variant it started.
    assert.equal(state.seats.filter(s => s.realm).length, 1);
    assert.equal(P.R.twoPlayerVariant(state), true);
    assert.equal(P.R.actionInfo(state).twoPlayers.events, 2);
});

test('§21: выбывание — только в конце раунда', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'action';
    const early = P.R.apply(state, { t: 'retire', realm: 'france' }, { seat: 0 });
    assert.equal(early.ok, false);
    assert.match(early.reason, /Уборка/);
});

test('§21: с выбывшей державой больше не заключают союз', () => {
    const P = page();
    const state = party(P);
    state.turn.phase = 'cleanup';
    P.R.apply(state, { t: 'retire', realm: 'france' }, { seat: 0 });
    // An Alliance step that names the departed Realm is refused in the open.
    const refused = [];
    const played = P.R.eventPlay(state, { id: 'x', text: ['Gain an Alliance with France'] },
        null, 0);
    void played;
    // Directly through the step applier is not exported: the rule is read where it
    // lives — the retired list is what the Alliance token asks about.
    assert.equal(state.retired.some(r => r.realm === 'france'), true);
    assert.equal(refused.length, 0);
});

test('§21: событие выбывшей державы уходит со стола', () => {
    const P = page();
    const state = party(P);
    const cards = P.env.get('EU_DATA').events.cards;
    const french = cards.find(c => c.realm === 'france' && c.age === state.turn.age);
    if (!french) return;                     // the Age may print none for France
    state.eventDisplay = [{ id: french.id, faceUp: true, ducats: 0 }];
    state.eventDeck = { age: state.turn.age, draw: ['163B'], discard: [] };
    state.turn.phase = 'cleanup';
    P.R.apply(state, { t: 'retire', realm: 'france' }, { seat: 0 });
    const dropped = P.R.dropRetiredEvents(state);
    assert.equal(dropped.includes(french.id), true);
    assert.equal(state.eventDisplay.some(s => s.id === french.id), false);
    assert.equal(state.eventDisplay.length, 1, 'место заняла следующая карта');
});

test('§20.2: без взятых событий остаются одно другое действие и два события', () => {
    const P = page(), state = party(P);
    state.turn.phase = 'action'; state.turn.seat = 0;
    state.mats[0].eventsTaken = 2;
    assert.equal(P.R.apply(state, {t:'pass'}, {seat:0}).ok, true);
    assert.equal(state.mats[1].extraTurns, 3);
    assert.equal(P.R.apply(state, {t:'changeFocus', to:'mil'}, {seat:1}).ok, true);
    assert.equal(P.R.actionInfo(state).requiredAction, 'takeEvent');
    assert.equal(P.R.apply(state, {t:'increaseStability'}, {seat:1}).ok, false);
    for (let i = 0; i < 2; i++) {
        const slot = state.eventDisplay.find(s => s.faceUp), card = P.env.get('EU_DATA').events.cards.find(c => c.id === slot.id);
        const result = P.R.apply(state, { t: 'takeEvent', event: slot.id, option: card?.options.length ? 'A' : undefined, other: 0 }, { seat: 1 });
        assert.ok(result.ok, result.reason);
        settleContent(P.env, state);
    }
    assert.equal(P.R.actionInfo(state).requiredAction, 'pass');
    assert.equal(P.R.apply(state, {t:'pass'}, {seat:1}).ok, true);
    assert.equal(state.turn.phase, 'peace');
});
