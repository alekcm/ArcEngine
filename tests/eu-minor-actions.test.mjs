// EU4: the Minor and Administrative Actions of rules/05 p. 16 — Change National
// Focus, Cut Ties, Increase Stability. The numbers are the printed ones.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { page as fakePage } from './eu-page.mjs';

function page() {
    const fake = fakePage();
    return { ...fake, R: fake.env.get('EURules'), Data: fake.env.get('EURulesData'),
        Geo: fake.env.get('EUGeography'), State: fake.env.get('EUState'),
        All: fake.env.get('EU_DATA') };
}

/** A started party in the Action Phase, Ottomans on the turn. */
function party(P) {
    const state = P.State.create({ seed: 7 });
    for (let i = 0; i < 6; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false,
            host: i === 0, connected: true });
    }
    const realms = ['ottomans', 'france', 'castile', 'england', 'austria', 'poland'];
    for (const [seat, realm] of realms.entries()) {
        P.R.apply(state, { t: 'pickRealm', realm }, { seat });
        P.R.apply(state, { t: 'setReady', ready: true }, { seat });
    }
    P.R.apply(state, { t: 'start' }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = 0;
    const mat = state.mats[0];
    mat.monarch = { adm: 9, dip: 9, mil: 9 };
    mat.hasTakenTurn = false;
    return state;
}

test('§5.3 Increase Stability costs 5 plus the current Stability', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.stability = -3;
    mat.monarch.adm = 9;
    let turn = P.R.apply(state, { t: 'increaseStability' }, { seat: 0 });
    assert.equal(turn.ok, true, turn.reason);
    assert.equal(turn.result.log.data.power, 2);
    assert.equal(mat.stability, -2);
    assert.equal(mat.monarch.adm, 7);
    mat.stability = 2;
    mat.monarch.adm = 9;
    mat.hasTakenTurn = false;
    state.turn.seat = 0;
    turn = P.R.apply(state, { t: 'increaseStability' }, { seat: 0 });
    assert.equal(turn.ok, true, turn.reason);
    assert.equal(turn.result.log.data.power, P.Data.STABILITY.INCREASE_BASE + 2);
    assert.equal(mat.stability, 3);
    mat.hasTakenTurn = false;
    state.turn.seat = 0;
    turn = P.R.apply(state, { t: 'increaseStability' }, { seat: 0 });
    assert.equal(turn.ok, false);
    assert.match(turn.reason, /пределе/);
});

test('Change National Focus moves at most 1 Power out of each other pool, up to 2', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.monarch = { adm: 5, dip: 5, mil: 5 };
    const turn = P.R.apply(state, { t: 'changeFocus', to: 'adm' }, { seat: 0 });
    assert.equal(turn.ok, true, turn.reason);
    assert.equal(mat.monarch.adm, 7, 'two Power moved in');
    assert.equal(mat.monarch.dip, 4);
    assert.equal(mat.monarch.mil, 4);
    mat.hasTakenTurn = false;
    state.turn.seat = 0;
    const twice = P.R.apply(state, { t: 'changeFocus', to: 'dip' }, { seat: 0 });
    assert.equal(twice.ok, false);
    assert.match(twice.reason, /раз в раунд/);
});

test('Change National Focus swaps cards for one fewer, and the discard pile grows', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    state.hands[0] = [
        { instance: 'x1', id: 'ADM-01-1', paid: true },
        { instance: 'x2', id: 'DIP-01-1', paid: true },
        { instance: 'x3', id: 'MIL-01-1', paid: true },
    ];
    const before = JSON.stringify(mat.monarch);
    const turn = P.R.apply(state, { t: 'changeFocus', discard: ['x1', 'x2', 'x3'] }, { seat: 0 });
    assert.equal(turn.ok, true, turn.reason);
    assert.equal(turn.result.log.data.drawn.length, 2, 'one card fewer than discarded');
    assert.equal(state.hands[0].length, 2);
    assert.equal(state.decks.ADM.discard.length, 1, 'discarded cards went to their pile');
    mat.focusTakenRound = null;
    mat.hasTakenTurn = false;
    state.turn.seat = 0;
    const bad = P.R.apply(state, { t: 'changeFocus', to: 'mil', discard: ['nope'] }, { seat: 0 });
    assert.equal(bad.ok, false);
    assert.match(bad.reason, /в руке нет карты/);
    assert.equal(JSON.stringify(mat.monarch), before, 'a refusal moves no Power');
});

test('Change National Focus may buy one card from the top 5 discards', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    state.decks.MIL.discard = ['MIL-02-1', 'MIL-03-1'];
    mat.monarch.dip = 5;
    mat.ducats = 20;
    const handBefore = state.hands[0].length;
    const turn = P.R.apply(state, { t: 'changeFocus', pick: true, deck: 'MIL' }, { seat: 0 });
    assert.equal(turn.ok, true, turn.reason);
    assert.equal(turn.result.log.data.picked, 'MIL-03-1', 'the top discard came back');
    assert.equal(mat.ducats, 20 - P.Data.FOCUS_ACTION.PICK_DUCATS);
    assert.equal(state.hands[0].length, handBefore + 1);
});

test('§5.2 Cut Ties returns Influence and a Claim to the Supply', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.influence = [{ area: 'THRACE', value: 2 }, { area: 'SEINE', value: 3 }];
    mat.claims = ['MACEDONIA'];
    const turn = P.R.apply(state, { t: 'cutTies', influence: ['THRACE'], claims: ['MACEDONIA'] }, { seat: 0 });
    assert.equal(turn.ok, true, turn.reason);
    assert.deepEqual(JSON.parse(JSON.stringify(mat.influence.map(i => i.area))), ['SEINE']);
    assert.deepEqual(mat.claims, []);
    const bad = P.R.apply(state, { t: 'cutTies', claims: ['MACEDONIA'] }, { seat: 0 });
    assert.equal(bad.ok, false);
    assert.match(bad.reason, /нет щита/);
});

test('§11.3 ending an Alliance discards 5 Influence there and leaves a Truce', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.alliances = ['france'];
    mat.influence = [{ area: 'SEINE', value: 4 }, { area: 'THRACE', value: 2 }];
    const turn = P.R.apply(state, { t: 'cutTies', alliances: ['france'] }, { seat: 0 });
    assert.equal(turn.ok, true, turn.reason);
    const ended = turn.result.log.data.ended;
    assert.equal(ended.length, 1);
    assert.equal(ended[0].truce, true);
    assert.ok(ended[0].influence > 0, 'Influence left the former Ally Areas');
    assert.deepEqual(mat.alliances, []);
    assert.equal(state.truces.length, 1, 'a Truce token went on the former Ally Capital');
    assert.ok(mat.influence.some(i => i.area === 'THRACE'), 'Influence elsewhere is untouched');
});

test('§11.3 an Ally at War costs 2 Stability and all the Influence there', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    mat.alliances = ['france'];
    mat.stability = 1;
    mat.influence = [{ area: 'SEINE', value: 4 }];
    state.wars = [{ attacker: 'france', defender: 'england', by: 'france' }];
    const turn = P.R.apply(state, { t: 'cutTies', alliances: ['france'] }, { seat: 0 });
    assert.equal(turn.ok, true, turn.reason);
    assert.equal(turn.result.log.data.ended[0].atWar, true);
    assert.equal(mat.stability, 1 - P.Data.CUT_TIES.STABILITY_AT_WAR);
    assert.deepEqual(JSON.parse(JSON.stringify(mat.influence)), [], 'all the Influence in the former Ally Areas came off');
});
