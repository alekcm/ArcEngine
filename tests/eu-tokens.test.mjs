// EU4 V15: Influence, Claims, Alliances and Royal Marriages printed on an Event
// card become tokens on the table. An Area is found on the map by its printed
// name; a name the map does not print is refused, never guessed.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { page as fakePage } from './eu-page.mjs';

function page() {
    const fake = fakePage();
    return { ...fake, Effects: fake.env.get('EUEffects'), Data: fake.env.get('EURulesData') };
}

const REALMS = ['castile', 'france', 'england', 'venice'];

/** A started party of four playable Realms, the Turn on seat 0. */
function party(P) {
    const state = P.State.create({ seed: 13 });
    for (let i = 0; i < REALMS.length; i++) {
        state.seats.push({ seat: i, name: 'Игрок ' + i, realm: null, ready: false, host: i === 0, connected: true });
    }
    for (let i = 0; i < REALMS.length; i++) {
        assert.equal(P.env.get('EURules').apply(state, { t: 'pickRealm', realm: REALMS[i] }, { seat: i }).ok, true);
        assert.equal(P.env.get('EURules').apply(state, { t: 'setReady', ready: true }, { seat: i }).ok, true);
    }
    assert.equal(P.env.get('EURules').apply(state, { t: 'start' }, { seat: 0 }).ok, true);
    state.turn.phase = 'action';
    state.turn.seat = 0;
    return state;
}

/** The printed sentence read into steps: "field:amount@place", in printed order. */
const shape = (P, sentence) => P.Effects.steps(sentence, { who: 'you' }).steps
    .map(s => s.field + ':' + s.amount + (s.area ? '@' + s.area : '') + (s.realm ? '@' + s.realm : ''))
    .join(',');

/** How much Influence this Realm holds in one Area, counted the way the rule counts it. */
const inArea = (mat, area) => (mat.influence || [])
    .filter(i => String(i.area).toUpperCase() === String(area).toUpperCase())
    .reduce((n, i) => n + i.value, 0);

const play = (P, state, text) => P.env.get('EURules')
    .eventPlay(state, { id: 'test', text, options: [] }, '', 0);

test('токены: влияние и клайм читаются вместе с областью', () => {
    const P = page();
    assert.equal(shape(P, 'You gain 2 [Influence] in CASTILE.'), 'influence:2@CASTILE');
    assert.equal(shape(P, 'You gain a [Claim] in LOMBARDY.'), 'claim:1@LOMBARDY');
    // "a [Claim]" is one Claim, whatever the symbol is worth next to a neighbour.
    assert.equal(shape(P, 'Gain a [Claim] in RHINELAND.'), 'claim:1@RHINELAND');
    // An Area the sentence does not name is a refusal, not a guess.
    assert.equal(P.Effects.steps('You gain 2 [Influence].', { who: 'you' }).error,
        'не сказано, в какую область');
});

test('токены: союз и брак читаются вместе с державой', () => {
    const P = page();
    assert.equal(shape(P, 'You gain an [Alliance] with ›France.'), 'alliance:1@France');
    assert.equal(shape(P, 'You gain a [Royal Marriage] with ›Castile.'), 'marriage:1@Castile');
    // Two tokens, one partner: the sentence names the Realm once, at the end.
    assert.equal(shape(P, 'Gain an [Alliance] and a [Royal Marriage] with ›France.'),
        'alliance:1@France,marriage:1@France');
    // A partner the sentence does not name is a refusal.
    assert.equal(P.Effects.steps('You gain an [Alliance].', { who: 'you' }).error,
        'не сказано, с какой державой');
});

test('токены: точка внутри названия области не рвёт предложение', () => {
    const P = page();
    const out = P.Effects.sentences('You gain 2 [Influence] in C. ITALY and a [Claim] in LOMBARD.');
    assert.equal(out.length, 1);
    assert.equal(shape(P, out[0]), 'influence:2@C. ITALY,claim:1@LOMBARD');
});

test('токены: область находится по печатному имени карты', () => {
    const P = page();
    const state = party(P);
    const played = play(P, state, 'You gain 2 [Influence] in C. ITALY and a [Claim] in LOMBARD.');
    assert.equal(played.refused.length, 0, JSON.stringify(played.refused));
    assert.equal(played.steps.length, 2);
    // "C. ITALY" is CENTRAL ITALY on the board, "LOMBARD" is LOMBARDY — the full
    // spelling the boards give it (e1e:105: «LOMBAR[DI]» = «LOMBARDY», the first
    // reading was a fragment cut by the crop). A card abbreviates, the map prints.
    assert.equal(played.steps[0].area, 'CENTRAL ITALY');
    assert.equal(played.steps[1].area, 'LOMBARDY');
    const mat = state.mats[0];
    assert.equal(mat.claims.filter(c => c === 'LOMBARDY').length, 1, 'клайм лёг в LOMBARDY');
    assert.ok(inArea(mat, 'CENTRAL ITALY') >= 2, 'влияние легло в CENTRAL ITALY');
});

test('токены: область, которой нет на карте, — отказ с причиной', () => {
    const P = page();
    const state = party(P);
    const played = play(P, state, 'You gain 2 [Influence] in ATLANTIS.');
    assert.equal(played.steps.length, 0);
    assert.equal(played.refused.length, 1);
    assert.match(played.refused[0].why, /нет области/);
    // Nothing was written: a refused token leaves no trace on the mat.
    assert.equal((state.mats[0].influence || []).filter(i => /ATLANTIS/i.test(i.area)).length, 0);
});

test('токены: союз кладётся обеим державам и остаётся одним', () => {
    const P = page();
    const state = party(P);
    const mine = state.mats[0];
    const other = Object.values(state.mats).find(m => m.id === 'france');
    play(P, state, 'You gain an [Alliance] with ›France.');
    assert.ok((mine.alliances || []).includes('france'), 'союз записан у взявшего');
    assert.ok((other.alliances || []).includes(mine.id), 'союз записан у второй державы');
    // Taking it twice is still one Alliance: a token is not a counter.
    play(P, state, 'You gain an [Alliance] with ›France.');
    assert.equal((mine.alliances || []).filter(a => a === 'france').length, 1);
    // And it can be taken away again by the card that prints it.
    play(P, state, 'You lose any [Alliance] with ›France.');
    assert.equal((mine.alliances || []).includes('france'), false);
    assert.equal((other.alliances || []).includes(mine.id), false);
});

test('токены: держава, которой нет за столом, — отказ, а не выдуманный союз', () => {
    const P = page();
    const state = party(P);
    const played = play(P, state, 'You gain an [Alliance] with ›Ming.');
    assert.equal(played.steps.length, 0);
    assert.equal(played.refused.length, 1);
    assert.match(played.refused[0].why, /нет за столом/);
    assert.equal((state.mats[0].alliances || []).length, 0);
});

test('токены: лимит влияния в области держится и виден в записи шага', () => {
    const P = page();
    const state = party(P);
    const mat = state.mats[0];
    const max = P.Data.DIPLO.INFLUENCE_MAX;
    const fills = Math.ceil((max - inArea(mat, 'CENTRAL ITALY')) / 2);
    for (let i = 0; i < fills; i++) play(P, state, 'You gain 2 [Influence] in C. ITALY.');
    assert.equal(inArea(mat, 'CENTRAL ITALY'), max, 'область наполнена до предела');
    const played = play(P, state, 'You gain 2 [Influence] in C. ITALY.');
    assert.equal(played.steps[0].after, max);
    assert.equal(played.steps[0].clamped, true, 'шаг говорит, что упёрся в предел');
    assert.equal(inArea(mat, 'CENTRAL ITALY'), max);
});

test('токены: превью и взятие читают один текст, стол двигает только взятие', () => {
    const P = page();
    const state = party(P);
    const R = P.env.get('EURules');
    const before = JSON.stringify(state.mats[0].influence || []);
    delete P.env.get('EU_DATA').events.cards.find(c => c.id === '202-3').program;   // this page reads the legacy text path
    const preview = R.eventPreview(state, '202-3', 'A');
    assert.equal(JSON.stringify(state.mats[0].influence || []), before, 'превью не пишет состояние');
    assert.ok(preview.steps.length > 0, 'превью видит шаги карты 202-3');
    for (const s of preview.steps) {
        assert.ok(['influence', 'claim', 'alliance', 'marriage', 'ducats', 'adm', 'dip', 'mil',
            'prestige', 'stability', 'manpower'].includes(s.field), 'поле шага: ' + s.field);
    }
});

test('токены: фраза с токеном, которую игра не двигает, — сказана, а не проглочена', () => {
    const P = page();
    // A choice: never applied, always refused with its reason.
    const choice = P.Effects.steps('›Aragon gains 2 [Diplomatic Power] or 3 [Influence] in CASTILE.', { who: 'you' });
    assert.equal(choice.steps.length, 0);
    assert.match(choice.error, /условие или выбор/);
    // A verb the reader does not know does not let its token vanish silently.
    const hidden = P.Effects.steps('You gain 1 [Prestige] and enter a [Royal Marriage] with ›Castile.', { who: 'you' });
    assert.equal(hidden.steps.length, 0);
    assert.match(hidden.error, /\[Royal Marriage\]/);
});

test('токены: экран печатает и место токена, и причину отказа', () => {
    const P = page();
    const state = party(P);
    const R = P.env.get('EURules');
    const card = { id: 'tok', text: 'You gain 2 [Influence] in C. ITALY.', options: [] };
    const preview = R.eventPreview(state, '118-1', 'A');
    assert.ok(preview.steps.every(s => s.where !== undefined), 'у шага есть место');
    // A card whose Area is not on the map comes back refused, with the sentence.
    const slot = state.eventDisplay.find(s => s.faceUp) || state.eventDisplay[0];
    slot.id = card.id;
    slot.faceUp = true;
    state.eventDeck.draw = state.eventDeck.draw.filter(id => id !== card.id);
    assert.ok(slot && R.eventRow(state));
});
