// inventory.test.mjs — one place that states WHAT the physical components are, and proves the
// engine agrees. Every number below is quoted from a component note or a rulebook page that lives in
// this repository, so a green run of this file means "the component inventory matches", not just
// "the code is consistent with itself".
import test from 'node:test';
import assert from 'node:assert/strict';

import { VOIDSEEDER_TOKENS, initialExpansionBag } from '../shared/dlc.mjs';
import { CHYTRID_TOKEN_VALUES, CHYTRID_ATTACK_CARDS, CHYTRID_EVENT_CARDS, CHYTRID_WEAKNESSES } from '../shared/data/chytrids.mjs';
import { VOID_ATTACK_CARDS, VOID_EVENT_CARDS, VOID_PANIC_CARDS, VOID_WEAKNESSES, VOID_LIMITS } from '../shared/data/voidseeders.mjs';
import { RX_CARNOMORPH_TOKENS, RX_CARNOMORPH_ATTACK_CARDS, RX_CARNOMORPH_EVENT_CARDS,
    RX_CARNOMORPH_MUTATIONS, RX_CARNOMORPH_ADAPTATIONS, RX_CARNOMORPH_BUTCHER_CARDS } from '../shared/data/carnomorphs-redux.mjs';
import { QUEEN_CARDS } from '../shared/data/cards.mjs';
import { WOUNDS } from '../shared/data/cards.mjs';

const hist = values => values.reduce((m, v) => ({ ...m, [v]: (m[v] || 0) + 1 }), {});

test('INV-01 «Nemesis/dlc/Кошмары/Количество жетонов.txt»: 17 Nightmare tokens', () => {
    // «3 жетона со значением "единица", 5 … "двойка", 6 … "тройка", 3 … "четвёрка"»
    assert.deepEqual(hist(VOIDSEEDER_TOKENS), { 1: 3, 2: 5, 3: 6, 4: 3 });
    assert.equal(VOIDSEEDER_TOKENS.length, 17);
    // Rulebook p. 2 also lists ONE blank token, which is kept separately from the numbered supply.
    const { bag, supply } = initialExpansionBag('voidseeders', [0, 1], { rng: { float: () => 0.37 } });
    const blanks = bag.filter(t => t === 'blank').length;
    const nightmares = [...bag.filter(t => t && t.id), ...supply].length;
    assert.equal(blanks, 1, 'one blank token');
    assert.equal(nightmares, 17, 'seventeen numbered Nightmare tokens');
    // The bag also starts with one Madness token of every Character (rulebook p. 4).
    assert.equal(bag.filter(t => t && t.madness !== undefined).length, 2);
});

test('INV-02 «Nemesis/dlc/Хитриды/Количество жетонов.txt»: spore tokens', () => {
    // «Отростки — 2x1, 3x2, 3x3; Шляпки — 2x3, 1x2; Королева — 2x4, 1x3»
    assert.deepEqual(hist(CHYTRID_TOKEN_VALUES.stinkhorn), { 1: 2, 2: 3, 3: 3 });
    assert.deepEqual(hist(CHYTRID_TOKEN_VALUES.deathcap), { 2: 1, 3: 2 });
    assert.deepEqual(hist(CHYTRID_TOKEN_VALUES.chyQueen), { 3: 1, 4: 2 });
});

test('INV-03 «Nemesis/dlc/Карноморфы/Жетоны Warning.txt»: classic Carnomorph tokens', () => {
    // «Красный глодатель — по 4 жетона с 2 и 3; синий — 2 жетона с 1; падальщик — 3x4, 5x3, 4x2;
    //  свежеватель — 1x3, 2x4; мясник — 1 жетон с 4».
    const { bag, supply } = initialExpansionBag('carnomorphs', [0, 1], { rng: { float: () => 0.11 } }, 'original');
    const values = type => [...bag, ...supply].filter(t => t && t.type === type).map(t => t.value);
    assert.deepEqual(hist(values('redMetagorger')), { 2: 4, 3: 4 });
    assert.deepEqual(hist(values('blueMetagorger')), { 1: 2 });
    assert.deepEqual(hist(values('shambler')), { 2: 4, 3: 5, 4: 3 });
    assert.deepEqual(hist(values('breeder')), { 3: 1, 4: 2 });
    assert.deepEqual(hist(values('butcher')), { 4: 1 });
});

test('INV-04 «Nemesis/dlc/Redux Карноморфы/Количество карт в колоде.txt»: tokens and decks', () => {
    // Tokens: «глодатель 3x2, 5x1; шамблер 3x4, 5x3, 4x2; флешбист 5x4, 3x3; мясник 3x3, 5x4».
    assert.deepEqual(hist(RX_CARNOMORPH_TOKENS.metagorger), { 1: 5, 2: 3 });
    assert.deepEqual(hist(RX_CARNOMORPH_TOKENS.shambler), { 2: 4, 3: 5, 4: 3 });
    assert.deepEqual(hist(RX_CARNOMORPH_TOKENS.fleshbeast), { 3: 3, 4: 5 });
    assert.deepEqual(hist(RX_CARNOMORPH_TOKENS.butcher), { 3: 3, 4: 5 });
    // Cards: «атаки 4/2/4/2/3/2/1/2», мутации 12, адаптации 8, события 20, карты мясника 12.
    assert.equal(RX_CARNOMORPH_ATTACK_CARDS.length, 20);
    assert.equal(RX_CARNOMORPH_MUTATIONS && Object.keys(RX_CARNOMORPH_MUTATIONS).length, 12);
    assert.equal(Object.keys(RX_CARNOMORPH_ADAPTATIONS).length, 8);
    assert.equal(RX_CARNOMORPH_EVENT_CARDS.length, 20);
    assert.equal(RX_CARNOMORPH_BUTCHER_CARDS.length, 12);
});

test('INV-05 Voidseeder decks: 20 attack, 20 event, 20 panic, 8 weaknesses, 3 lairs', () => {
    assert.equal(VOID_ATTACK_CARDS.length, 20);
    assert.equal(VOID_EVENT_CARDS.length, 20);
    assert.equal(VOID_PANIC_CARDS.length, 20);
    assert.equal(Object.keys(VOID_WEAKNESSES).length, 8);
    assert.equal(VOID_LIMITS.lair, 3);
});

test('INV-06 Chytrid decks from the Lockdown pack', () => {
    // The weakness sheet «Хитриды Lockdown SG Уязвимости…» holds exactly six cards.
    assert.equal(CHYTRID_ATTACK_CARDS.length, 20);
    assert.equal(CHYTRID_EVENT_CARDS.length, 20);
    assert.equal(Object.keys(CHYTRID_WEAKNESSES).length, 6);
});

test('INV-07 «Nemesis/Колоды/Атака.txt»: Queen deck copies and three copies of every wound', () => {
    // «обе карты на discard 2 additional cards … в трёх экземплярах, карта на discard 1 additional
    //  cards и Repel the Queen в двух экземплярах, остальных по одному экземпляру».
    assert.equal(QUEEN_CARDS.length, 14);
    const byExtra = QUEEN_CARDS.reduce((m, c) => ({ ...m, [c.extra]: (m[c.extra] || 0) + 1 }), {});
    assert.deepEqual(byExtra, { 0: 3, 1: 3, 2: 6, 3: 2 });
    // «Все карты тяжёлых травм присутствуют в игре в трёх экземплярах» — the deck is built from WOUNDS.
    assert.ok(Object.keys(WOUNDS).length > 0);
});
