// EU4 V14: the printed sentences of an Event card become steps on the table.
// A sentence the game cannot execute is refused in the open; nothing is invented.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { page as fakePage } from './eu-page.mjs';

function page() {
    const fake = fakePage();
    return { ...fake, Effects: fake.env.get('EUEffects'), Data0: fake.env.get('EU_DATA') };
}

const REALMS = ['castile', 'france', 'england'];

/** A started party with three Realms. */
function party(P, n = 3) {
    const state = P.State.create({ seed: 13 });
    for (let i = 0; i < n; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (let i = 0; i < n; i++) {
        assert.equal(P.env.get('EURules').apply(state, { t: 'pickRealm', realm: REALMS[i] }, { seat: i }).ok, true);
        assert.equal(P.env.get('EURules').apply(state, { t: 'setReady', ready: true }, { seat: i }).ok, true);
    }
    assert.equal(P.env.get('EURules').apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    return state;
}

/** Action Phase, the Turn on `seat`, one face-up card replaced by `id`. */
function stage(state, P, id, seat = 0) {
    const R = P.env.get('EURules');
    if (state.turn.phase !== 'action') R.apply(state, { t: 'nextPhase' }, { seat: 0 });
    state.turn.phase = 'action';
    state.turn.seat = seat;
    state.mats[seat].hasTakenTurn = false;
    const slot = state.eventDisplay.find(s => s.faceUp) || state.eventDisplay[0];
    slot.id = id;
    slot.faceUp = true;
    const inDeck = state.eventDeck.draw.indexOf(id);
    if (inDeck >= 0) state.eventDeck.draw.splice(inDeck, 1);
    return slot;
}

test('эффекты: простая фраза карты читается в шаги', () => {
    const P = page();
    const E = P.Effects;
    const step = (sentence, who = { who: 'you' }) => E.steps(sentence, who);
    // Compared as text, never as a deep-equal across two script realms.
    const shape = (sentence) => step(sentence).steps.map(s => s.field + ':' + s.amount).join(',');
    assert.equal(shape('You gain 2 [Diplomatic Power].'), 'dip:2');
    assert.equal(shape('Pay 3 [Ducats].'), 'ducats:-3');
    assert.equal(shape('Lose 1 [Stability].'), 'stability:-1');
    assert.equal(shape('You gain a [Prestige].'), 'prestige:1');
    // Two resources in one sentence are two steps, in the order printed.
    assert.equal(shape('You gain 4 [Military Power] and a free *Recruit* Action, but lose 2 [Stability].'),
        'mil:4,stability:-2');
});

test('эффекты: чьи числа — говорит само предложение', () => {
    const P = page();
    const E = P.Effects;
    assert.equal(E.actorOf('You gain 1 [Stability].', { castile: true }).who, 'you');
    assert.equal(E.actorOf('Gain 1 [Stability].', { castile: true }).who, 'you');
    assert.equal(E.actorOf('›Aragon gains 1 [Prestige].', { aragon: true }).who, 'aragon');
    // A Realm that is not at the table has nobody to act on.
    assert.match(E.actorOf('›Aragon gains 1 [Prestige].', { castile: true }).error, /не за столом/);
    // "All PRs" is more than one Realm: refused, not guessed.
    assert.match(E.actorOf('All PRs with Distant [Towns] gain 2 [Unrest].', { castile: true }).error, /не одной державы/);
});

test('эффекты: что игра не умеет — названо, а не проглочено', () => {
    const P = page();
    const E = P.Effects;
    const actor = { who: 'you' };
    // A condition, a choice and a repeat are not a plain step.
    assert.match(E.steps('You may pay 2 [Administrative Power].', actor).error, /условие/);
    assert.match(E.steps('Gain 1 [Ducats] for each [Town].', actor).error, /условие/);
    // A token the game places in a named Area is not moved by a number here.
    assert.match(E.steps('Gain 2 [Influence].', actor).error, /област/);
    // V16 (§14.1): Unrest is a token in a named Area — with no Area it is refused,
    // and with one it is a step (V16 shows the token on the board).
    assert.match(E.steps('Gain 2 [Unrest].', actor).error, /област/);
    assert.equal(E.steps('Gain 2 [Unrest] in LEON.', actor).steps.map(s => s.field + ':' + s.amount).join(','),
        'unrest:2');
    // An unknown symbol is refused by its printed name.
    // V17 (§19.1): a Cardinal is a cube on the Curia track — a step, not a refusal.
    assert.equal(E.steps('Gain 1 [Cardinal].', actor).steps.map(s => s.field + ':' + s.amount).join(','),
        'cardinal:1');
    // A sentence without a verb that moves numbers does nothing and says so.
    assert.match(E.steps('Flip all [Royal Marriage tokens].', actor).error, /ни одного числа|не читается/);
});

test('эффекты: взятие карты двигает то, что напечатано', () => {
    const P = page();
    const R = P.env.get('EURules');
    const state = party(P);
    const slot = stage(state, P, '369B');   // A: +4 Military Power, −2 Stability
    slot.ducats = 0;
    const before = { mil: state.mats[0].monarch.mil, stability: state.mats[0].stability };
    const r = R.apply(state, { t: 'takeEvent', event: '369B', option: 'A' }, { seat: 0 });
    assert.equal(r.ok, true, r.reason);
    assert.equal(state.mats[0].monarch.mil, Math.min(P.env.get('EURulesData').MONARCH.CAP, before.mil + 4));
    assert.equal(state.mats[0].stability, before.stability - 2);
    const steps = r.result.log.data.steps;
    assert.equal(steps.map(s => s.field + ':' + s.before + '>' + s.after).join(','),
        'mil:' + before.mil + '>' + (before.mil + 4) + ',stability:' + before.stability + '>' + (before.stability - 2));
});

test('эффекты: запас не уходит в минус, и это видно в записи', () => {
    const P = page();
    const R = P.env.get('EURules');
    const state = party(P);
    state.mats[0].ducats = 1;
    stage(state, P, '121-2');               // B: "›Burgundy loses 2 [Prestige] and 6 [Ducats]"
    const play = R.eventPlay(state, { text: 'You lose 6 [Ducats].', options: [] }, '', 0);
    assert.equal(state.mats[0].ducats, 0, 'казна не уходит в минус');
    assert.equal(play.steps[0].clamped, true, 'урезание названо');
});

test('эффекты: чужая держава на карте получает своё, не активный игрок', () => {
    const P = page();
    const R = P.env.get('EURules');
    const state = party(P);
    const beforeCastile = state.mats[0].monarch.mil;
    // "›France gains 2 [Military Power]" — France is at the table, so it is France.
    const play = R.eventPlay(state, { text: '›France gains 2 [Military Power].', options: [] }, '', 0);
    assert.equal(play.steps.length, 1);
    assert.equal(play.steps[0].who, 'france');
    assert.equal(state.mats[0].monarch.mil, beforeCastile, 'активный игрок не тронут');
    assert.equal(state.mats[1].monarch.mil, 3 + 2);
});

test('эффекты: превью карты совпадает с тем, что возьмёт взятие', () => {
    const P = page();
    const R = P.env.get('EURules');
    const state = party(P);
    const preview = R.eventPreview(state, '369B', 'A');
    assert.equal(preview.steps.map(s => s.field + ':' + s.amount).join(','), 'mil:4,stability:-2');
    assert.equal(preview.refused.length, 0);
    stage(state, P, '369B');
    const r = R.apply(state, { t: 'takeEvent', event: '369B', option: 'A' }, { seat: 0 });
    assert.equal(r.result.log.data.steps.map(s => s.field + ':' + s.amount).join(','),
        'mil:4,stability:-2', 'превью и взятие говорят одно');
});

test('эффекты: вид отдаёт превью у каждой открытой карты и закрытой — нет', () => {
    const P = page();
    const state = party(P);
    const v = P.View.build(state, 0);
    const card = v.events.cards.find(c => c.faceUp && c.options.length);
    assert.ok(card, 'на столе есть карта с выбором');
    for (const o of card.options) {
        assert.ok(o.preview, 'у варианта есть превью');
        assert.equal(Array.isArray(o.preview.steps), true);
        assert.equal(Array.isArray(o.preview.refused), true);
    }
    for (const back of v.events.cards.filter(c => !c.faceUp)) {
        assert.equal(back.preview, null, 'закрытая карта ничего не обещает');
    }
});

test('эффекты: экран печатает и то, что сработает, и то, что нет', () => {
    const P = page();
    const state = party(P);
    const slot = state.eventDisplay.find(s => s.faceUp);
    slot.id = '369B';
    const fake = P;
    fake.App.view = P.View.build(state, 0);
    fake.App.init();
    fake.made.length = 0;
    fake.App.show('events');
    const html = fake.made.map(e => e.innerHTML || '').join('');
    assert.match(html, /Military Power/);
    assert.match(html, /Stability/);
});

test('эффекты: точка внутри названия области не рвёт предложение', () => {
    const P = page();
    const E = P.Effects;
    const parts = E.sentences('You gain 2 [Influence] in NAPLES or C. ITALY. Then nothing.');
    assert.equal(parts[0], 'You gain 2 [Influence] in NAPLES or C. ITALY.');
    assert.equal(parts.length, 2);
    // Two real sentences stay two, even when both are short and start with a verb.
    assert.equal(E.sentences('You gain 1 [Stability]. You gain 1 [Prestige].').length, 2);
});
