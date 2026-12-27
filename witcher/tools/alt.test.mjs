// The alternative balance (альтернативный баланс): the lobby setting and every rule it changes —
// Сражение before the fight and by level, Защита's free card, the Alchemy recipe and mutagen pick,
// the city potion choice, the after-battle elixir return, the Cat mulligan, the Manticore reuse,
// the enhanced potions, the mage renames and Dagon's trophy. Design: docs/witcher/02-decisions.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, apply, options, actingSeat } from '../shared/engine/core.mjs';
import { push, run } from '../shared/engine/flow.mjs';
import { viewFor } from '../shared/view.mjs';
import { botCommand } from '../shared/bots.mjs';
import { CARDS, MONSTER } from '../shared/engine/util.mjs';
import { linkIndex, comboError, specError, activeEffectError, elixirError } from '../shared/engine/fight.mjs';
import { skConsequences } from '../shared/engine/skellige.mjs';
import { normalizeBalance, altOn, BALANCES, potionName, mutagenName } from '../shared/data/rules-data.mjs';
import { fightScenario, TRAIL_ALL } from './scenarios.mjs';
import { playGame } from './sim.mjs';

const ok = (r) => assert.ok(r.ok, r.err);
const answerPrompt = (st, ids) => {
    const pr = st.prompt;
    return apply(st, pr.seat, pr.kind === 'choice'
        ? { t: 'answer', choice: pr.options.find(o => !o.disabled).id }
        : { t: 'answer', ids: ids || pr.ids.slice(0, pr.min) });
};
/** Run the engine until `stop()`. Prompts go to `onPrompt(pr)` first (true — handled), else are
 *  answered generically; at a witcher stage without `fightThrough` the run stops there.
 *  Returns 'stop' | 'over' | 'idle' | 'timeout'. */
function drive(st, { stop = () => false, onPrompt = null, fightThrough = false, limit = 900 } = {}) {
    for (let guard = 0; guard < limit; guard++) {
        if (stop()) return 'stop';
        if (st.prompt) {
            if (onPrompt && onPrompt(st.prompt)) continue;
            const r = answerPrompt(st);
            if (!r.ok) throw new Error(`answer ${st.prompt.op}: ${r.err}`);
            continue;
        }
        if (st.stage === 'over') return 'over';
        if (st.fight && st.fight.stage === 'witcher') {
            if (stop()) return 'stop';
            if (!fightThrough) return 'stop';
            const seat = st.fight.seat;
            const p = st.players[seat];
            const r = apply(st, seat, { t: 'combo', ids: p.hand.length ? [p.hand[0]] : [] });
            if (!r.ok) throw new Error(`combo: ${r.err}`);
            continue;
        }
        const seat = actingSeat(st);
        if (seat == null) return 'idle';
        const r = apply(st, seat, botCommand(viewFor(st, seat), { options: options(st, seat) }));
        if (!r.ok) throw new Error(`bot: ${r.err}`);
    }
    return 'timeout';
}
/** Stand in a monster's location ready to fight. */
function atFight(st, seat = 0) {
    const p = st.players[seat];
    const slot = st.slots.find(s => s.mon);
    p.loc = slot.token;
    st.turn.moved = true;
    if (!p.trackTokens[slot.terrain]) p.trackTokens[slot.terrain] = st.locPiles[slot.terrain].pop();
    return p;
}
const newGame = (opts = {}) => {
    const st = createGame({ seed: 8, players: [{ name: 'A', school: 'wolf' }, { name: 'B', school: 'cat', bot: 1 }], ...opts });
    while (st.prompt) ok(answerPrompt(st));
    return st;
};

// ---------------------------------------------------------------------------------------------
// The setting itself
// ---------------------------------------------------------------------------------------------
test('баланс: настройка лобби доходит до партии, правило возврата эликсиров в альтернативном балансе выключено', () => {
    assert.equal(normalizeBalance('alt'), 'alt');
    assert.equal(normalizeBalance('нет такого'), 'classic');
    assert.ok(BALANCES.alt && BALANCES.classic);
    const alt = createGame({ seed: 1, players: [{ name: 'A', school: 'wolf' }], balance: 'alt', rules: { elixirReturn: true, bombs: true } });
    assert.equal(alt.balance, 'alt');
    assert.ok(altOn(alt));
    assert.equal('elixirReturn' in alt.rules, false, 'возврат не является правилом стола');
    assert.equal('bombs' in alt.rules, false, 'правило выбора/возврата бомб удалено');
    assert.equal(viewFor(alt, 0).balance, 'alt');
    const cls = createGame({ seed: 1, players: [{ name: 'A', school: 'wolf' }], rules: { elixirReturn: true } });
    assert.equal(cls.balance, 'classic');
    assert.equal('elixirReturn' in cls.rules, false, 'устаревшее правило игнорируется');
    assert.equal(normalizeBalance(cls.balance), 'classic');
});

// ---------------------------------------------------------------------------------------------
// Point 8: no cards and no mutagens on level-up
// ---------------------------------------------------------------------------------------------
test('альт: уровень персонажа не даёт ни карт, ни мутагенов', () => {
    const st = newGame({ seed: 4, exp: TRAIL_ALL, balance: 'alt' });
    const p = st.players[0];
    p.skills = { combat: 2, defense: 2, alchemy: 2, spec: 2 };   // all above level 1
    const hand = p.hand.length, muts = st.mutagenDeck.length;
    push(st, { op: 'raiseSkill', seat: 0, skill: 'combat', why: 'тест' });
    run(st);
    assert.equal(p.level, 2, 'уровень растёт, когда все навыки выше него');
    assert.equal(p.hand.length, hand, 'карт за уровень нет');
    assert.equal(st.mutagenDeck.length, muts, 'мутагены за уровень не берутся');
    assert.ok(st.log.some(l => /достигает 2-го уровня ведьмака/.test(l.t)));
});

// ---------------------------------------------------------------------------------------------
// Points 1–2: the combat skill tops the hand up before the fight, and the fight draw equals the level
// ---------------------------------------------------------------------------------------------
test('альт: «Сражение» в начале битвы добирает до 0/1/2/3 карт в руке, если в руке меньше', () => {
    /** Fight with a quiet monster (MON-07: shield loss only, the hand is untouched before altStart)
     *  and the given combat skill / starting hand size; returns the state at the witcher turn. */
    const runCase = (combat, handSize, balance = 'alt') => {
        const st = fightScenario();
        st.balance = balance;
        const p = st.players[0];
        const slot = st.slots.find(s => s.mon);
        slot.mon = 'MON-07';
        p.skills.combat = combat;
        const extra = p.hand.slice(handSize);
        p.hand = p.hand.slice(0, handSize);
        p.discard.push(...extra);
        ok(apply(st, 0, { t: 'fight' }));
        assert.equal(drive(st), 'stop', 'дошли до хода ведьмака');
        return st;
    };
    // Сражение III → цель 2: рука 0 → 2, рука 1 → 2, рука 2 → 2 (без добора), рука 5 → 5 (без добора).
    {
        const st = runCase(3, 0);
        assert.equal(st.players[0].hand.length, 2, 'Сражение 3, рука 0 → добирает до 2');
        assert.ok(st.log.some(l => /навык Сражения 3 — добирает до 2 карт\(ы\) в руке \(было 0, взято 2\) перед сражением/.test(l.t)));
    }
    {
        const st = runCase(3, 1);
        assert.equal(st.players[0].hand.length, 2, 'Сражение 3, рука 1 → добирает до 2');
        assert.ok(st.log.some(l => /навык Сражения 3 — добирает до 2 карт\(ы\) в руке \(было 1, взято 1\) перед сражением/.test(l.t)));
    }
    {
        const st = runCase(3, 2);
        assert.equal(st.players[0].hand.length, 2, 'Сражение 3, рука 2 → уже 2, добора нет');
        assert.ok(st.log.some(l => /навык Сражения 3 — рука 2 уже не меньше 2, добора нет/.test(l.t)));
    }
    {
        const st = runCase(3, 5);
        assert.equal(st.players[0].hand.length, 5, 'Сражение 3, рука 5 → больше цели, добора нет');
        assert.ok(st.log.some(l => /навык Сражения 3 — рука 5 уже не меньше 2, добора нет/.test(l.t)));
    }
    // Остальные уровни: II → до 1, IV–V → до 3, I → до 0 (никогда не добирает).
    assert.equal(runCase(2, 0).players[0].hand.length, 1, 'Сражение 2, рука 0 → до 1');
    assert.equal(runCase(4, 1).players[0].hand.length, 3, 'Сражение 4, рука 1 → до 3');
    assert.equal(runCase(5, 0).players[0].hand.length, 3, 'Сражение 5, рука 0 → до 3');
    assert.equal(runCase(1, 0).players[0].hand.length, 0, 'Сражение 1 → цель 0, добора нет');
    // Classic balance: the same skill draws nothing before the fight, even with an empty hand.
    const c = runCase(3, 0, 'classic');
    assert.equal(c.players[0].hand.length, 0, 'в классике карты перед сражением нет');
});

test('альт: добор в конце хода битвы равен уровню персонажа, а не навыку Сражения', () => {
    const runCase = (balance) => {
        const st = fightScenario();
        st.balance = balance;
        const p = st.players[0];
        p.skills.combat = 1;
        p.level = 4;
        ok(apply(st, 0, { t: 'fight' }));
        assert.equal(drive(st), 'stop');
        // A quiet monster (no draw modifiers) and the step that resolves a combo's draw.
        st.fight.mon = 'MON-01';
        const solo = p.hand.find(id => { const fx = CARDS[id].fx; return !fx.draw && !fx.top && !fx.ret && !fx.sparks && !fx.breath; });
        assert.ok(solo, 'в руке есть карта без доборов: ' + p.hand.join(','));
        // Room for the whole draw under HAND_LIMIT 7 and a deck that can supply it.
        p.hand = [solo, ...p.hand.filter(id => id !== solo).slice(0, 2)];
        while (p.deck.length < 8) p.deck.push(p.hand[0]);
        const hand = p.hand.length;
        push(st, { op: 'comboAfterDamage', fight: 1, wolfDraw: 0, shield: 0, top: 0, ret: [], draw: 0, ids: [solo], freeAt: null });
        run(st);
        // The monster's answer may discard cards afterwards — the log line is the claim.
        return st;
    };
    const alt = runCase('alt');
    assert.ok(alt.log.some(l => /берёт 4 карт\(ы\) в конце хода битвы/.test(l.t)), 'добор = уровень 4 (навык Сражения 1)');
    const cls = runCase('classic');
    assert.ok(cls.log.some(l => /берёт 1 карт\(ы\) в конце хода битвы/.test(l.t)), 'в классике добор по навыку Сражения 1');
});

// ---------------------------------------------------------------------------------------------
// Point 3: «Защита» picks a free card of cost 0/1/2 on levels 2/3/4
// ---------------------------------------------------------------------------------------------
test('альт: навык Защиты 2/3/4 — бесплатная карта стоимости 0/1/2 в сброс', () => {
    const st = fightScenario();
    st.balance = 'alt';
    const p = st.players[0];
    assert.equal(p.skills.defense, 2, 'сценарий: Защита 2');
    const gold = p.gold, disc = p.discard.length;
    push(st, { op: 'raiseSkill', seat: 0, skill: 'defense', why: 'тест' });
    run(st);
    assert.ok(st.prompt, 'предложен выбор карты');
    assert.equal(st.prompt.ui, 'defReward');
    assert.equal(st.prompt.min, 1);
    assert.ok(st.prompt.ids.length >= 1 && st.prompt.ids.length <= 3, 'до 3 карт');
    assert.ok(st.prompt.ids.every(id => CARDS[id].cost === 1), 'Защита 3 → стоимость 1');
    const pick = st.prompt.ids[0];
    ok(answerPrompt(st, [pick]));
    assert.ok(p.discard.includes(pick), 'карта в сбросе');
    assert.equal(p.discard.length, disc + 1);
    assert.equal(p.gold, gold, 'бесплатно');
    // Level 4 → cost 2.
    push(st, { op: 'raiseSkill', seat: 0, skill: 'defense', why: 'тест' });
    run(st);
    assert.ok(st.prompt && st.prompt.ui === 'defReward');
    assert.ok(st.prompt.ids.every(id => CARDS[id].cost === 2), 'Защита 4 → стоимость 2');
    ok(answerPrompt(st, [st.prompt.ids[0]]));
    // Classic balance: no such prompt at all.
    const c = fightScenario();
    push(c, { op: 'raiseSkill', seat: 0, skill: 'defense', why: 'тест' });
    run(c);
    assert.equal(c.prompt, null, 'в классике награды нет');
});

// ---------------------------------------------------------------------------------------------
// Points 4 and 7: the Alchemy recipe choice and the city potion choice
// ---------------------------------------------------------------------------------------------
test('альт: рост Алхимии — выбор рецепта из 3 случайных зелий, копия сразу у игрока', () => {
    const st = fightScenario();
    st.balance = 'alt';
    const p = st.players[0];
    const elix = p.elixirs.length, deck = st.elixirDeck.length + st.elixirDiscard.length;
    push(st, { op: 'raiseSkill', seat: 0, skill: 'alchemy', why: 'тест' });
    run(st);
    assert.ok(st.prompt && st.prompt.ui === 'potion' && st.prompt.recipe, 'выбор рецепта');
    assert.equal(st.prompt.ids.length, 3, '3 случайных зелья');
    assert.equal(st.prompt.min, 1, 'без мутагенов отказаться нельзя');
    assert.ok(st.prompt.ids.every(id => /^POTION-0[1-7]$/.test(id)), 'базовые id зелий');
    const first = st.prompt.ids[0];
    ok(answerPrompt(st, [first]));
    assert.deepEqual(p.recipes, [first], 'рецепт записан');
    assert.equal(p.elixirs.length, elix + 1, 'зелье сразу взято');
    assert.equal(st.elixirDeck.length + st.elixirDiscard.length, deck - 1, 'копия взята из колоды');
    // The next level offers 3 others — the improved recipe is out of the pool.
    push(st, { op: 'raiseSkill', seat: 0, skill: 'alchemy', why: 'тест' });
    run(st);
    assert.ok(st.prompt && st.prompt.ui === 'potion');
    assert.equal(st.prompt.ids.length, 3);
    assert.ok(!st.prompt.ids.includes(first), 'улучшенное зелье не предлагается снова');
    const second = st.prompt.ids[0];
    ok(answerPrompt(st, [second]));
    assert.deepEqual(p.recipes, [first, second]);
    // Classic balance: a random elixir, no choice, no recipes.
    const c = fightScenario();
    const cp = c.players[0];
    const cel = cp.elixirs.length;
    push(c, { op: 'raiseSkill', seat: 0, skill: 'alchemy', why: 'тест' });
    run(c);
    assert.equal(cp.elixirs.length, cel + 1, 'классика: случайное зелье');
    assert.equal(cp.recipes, undefined);
});

test('альт: отказ от рецепта Алхимии — вместо него 2 мутагена из 5 открытых, и выбор окончательный', () => {
    const st = newGame({ seed: 21, exp: TRAIL_ALL, balance: 'alt' });
    const p = st.players[0];
    push(st, { op: 'raiseSkill', seat: 0, skill: 'alchemy', why: 'тест' });
    run(st);
    assert.ok(st.prompt && st.prompt.ui === 'potion' && st.prompt.recipe, 'выбор рецепта');
    assert.equal(st.prompt.min, 0, 'отказ разрешён');
    assert.equal(st.prompt.skipLabel, 'Взять мутагены вместо рецепта');
    const rec0 = (p.recipes || []).length, mut0 = (p.mutagens || []).length;
    ok(answerPrompt(st, []));                       // decline the recipe
    assert.equal((p.recipes || []).length, rec0, 'рецепт не взят');
    assert.ok(st.prompt && st.prompt.from === 'mutagens' && st.prompt.min === 2, 'сразу выбор мутагенов');
    assert.equal(st.prompt.ids.length, 5, '5 открытых мутагенов');
    ok(answerPrompt(st, st.prompt.ids.slice(0, 2)));
    assert.equal((p.mutagens || []).length, mut0 + 2, '2 мутагена взяты');
    assert.equal((p.recipes || []).length, rec0, 'к выбору рецепта не вернуться');
    assert.equal(st.prompt, null, 'после отказа новых запросов нет');
});

test('альт: улучшенная Ласточка даёт 2 щита вместо 1', () => {
    const st = fightScenario();
    st.balance = 'alt';
    const p = st.players[0];
    p.recipes = ['POTION-01'];
    p.skills.defense = 4;               // щит может вырасти до 4
    p.shield = 1;
    ok(apply(st, 0, { t: 'fight' }));
    assert.equal(drive(st), 'stop');
    ok(apply(st, 0, { t: 'elixir', id: 'POTION-01#9' }));
    assert.equal(p.shield, 3, '1 + 2 = 3');
});

test('альт: Неясыть по рецепту работает при руке в 2 карты (печатно — 1 карта или меньше)', () => {
    const st = fightScenario();
    st.balance = 'alt';
    const p = st.players[0];
    p.recipes = ['POTION-06'];
    p.elixirs.push('POTION-06#7');
    ok(apply(st, 0, { t: 'fight' }));
    assert.equal(drive(st), 'stop');
    const full = p.hand.slice();
    // The recipe loosens the printed gate: 2 cards in hand are fine, 3 are not.
    p.hand = full.slice(0, 2);
    assert.equal(elixirError(st, p, 'POTION-06#7'), null, 'рецепт: рука 2 разрешена');
    p.hand = full.slice(0, 3);
    assert.match(elixirError(st, p, 'POTION-06#7'), /2 карты или меньше/, 'рецепт: рука 3 — нет');
    // Without the recipe the printed text holds: 1 card or fewer.
    p.recipes = [];
    p.hand = full.slice(0, 2);
    assert.match(elixirError(st, p, 'POTION-06#7'), /1 карта или меньше/, 'без рецепта: рука 2 — нет');
    p.hand = full.slice(0, 1);
    assert.equal(elixirError(st, p, 'POTION-06#7'), null, 'без рецепта: рука 1 разрешена');
});

test('альт: в городе с действием «эликсир» игрок выбирает 1 из 3 случайных зелий', () => {
    const st = newGame({ seed: 8, balance: 'alt' });
    const p = st.players[0];
    p.loc = 11;                        // LOC_ACTIONS: зелья
    st.turn.moved = true;
    p.recipes = ['POTION-01'];         // рецепт уже улучшен — в городе зелье всё равно продаётся
    const before = p.elixirs.length;
    ok(apply(st, 0, { t: 'loc' }));
    assert.ok(st.prompt && st.prompt.ui === 'potion' && !st.prompt.recipe, 'выбор зелья, не рецепта');
    assert.equal(st.prompt.ids.length, 3, '1 из 3 случайных');
    assert.ok(st.prompt.ids.every(id => /^POTION-0[1-7]$/.test(id)), 'базовые id зелий');
    const want = st.prompt.ids[st.prompt.ids.length - 1];
    ok(answerPrompt(st, [want]));
    assert.equal(p.elixirs.length, before + 1);
    assert.ok(p.elixirs[p.elixirs.length - 1].startsWith(want + '#'), 'взято выбранное зелье');
    assert.deepEqual(p.recipes, ['POTION-01'], 'покупка рецепт не улучшает');
    // Classic balance: a plain random elixir without a prompt.
    const c = newGame({ seed: 8 });
    const cp = c.players[0];
    cp.loc = 11;
    c.turn.moved = true;
    const cbefore = cp.elixirs.length;
    ok(apply(c, 0, { t: 'loc' }));
    assert.equal(c.prompt, null, 'классика: случайное зелье без выбора');
    assert.equal(cp.elixirs.length, cbefore + 1);
});

// ---------------------------------------------------------------------------------------------
// Point 6: the after-battle elixir return by the Alchemy skill —
// I: 1 for 2 gold, II: 1 for 1, III: 2 for 1 each, IV: 2 (the first free, the second 1 gold);
// the skill trophy — 4 for free.
// ---------------------------------------------------------------------------------------------
test('альт: после битвы возврат по навыку Алхимии — таблица I–IV и трофей', () => {
    /** Fight through to the return prompt with the given skill / gold / trophy / drinks. */
    const back = ({ alchemy, gold = 5, trophy = false, drinks = 1 } = {}) => {
        const st = fightScenario();
        st.balance = 'alt';
        const p = st.players[0];
        p.skills.alchemy = alchemy;
        p.gold = gold;
        if (trophy) p.trophies.push({ kind: 'skill', id: 'SKILL-ALCHEMY#1' });
        ok(apply(st, 0, { t: 'fight' }));
        for (let i = 0; i < drinks; i++) {
            ok(apply(st, 0, { t: 'elixir', id: p.elixirs[0] }));
            // Some potions ask a question of their own (e.g. Петри) — answer it.
            let g = 0;
            while (st.prompt && g++ < 20) answerPrompt(st);
        }
        assert.equal(drive(st, { fightThrough: true, stop: () => !st.fight && (!st.prompt || st.prompt.ui === 'elixirBack') }), 'stop');
        assert.ok(st.prompt && st.prompt.ui === 'elixirBack', 'предложен возврат');
        return { st, p };
    };
    /** Answer the return with the first n potions; returns the gold before the payment. */
    const answer = (st, n) => {
        const pr = st.prompt;
        const gold = st.players[pr.seat].gold;
        ok(answerPrompt(st, pr.ids.slice(0, n)));
        return gold;
    };

    // Level 1: 1 potion for 2 gold.
    {
        const { st, p } = back({ alchemy: 1 });
        assert.deepEqual(st.prompt.price, [0, 2]);
        assert.equal(st.prompt.max, 1);
        const gold = answer(st, 1);
        assert.equal(p.gold, gold - 2, '2 золота');
        assert.equal(p.elixirs.length, 2, 'зелье вернулось');
    }
    // Level 2: 1 potion for 1 gold.
    {
        const { st, p } = back({ alchemy: 2 });
        assert.deepEqual(st.prompt.price, [0, 1]);
        assert.equal(st.prompt.max, 1);
        const gold = answer(st, 1);
        assert.equal(p.gold, gold - 1, '1 золото');
        assert.equal(p.elixirs.length, 2, 'зелье вернулось');
    }
    // Level 3: 2 potions, 1 gold each (2 gold for both).
    {
        const { st, p } = back({ alchemy: 3, drinks: 2 });
        assert.deepEqual(st.prompt.price, [0, 1, 2]);
        assert.equal(st.prompt.max, 2);
        const gold = answer(st, 2);
        assert.equal(p.gold, gold - 2, 'по 1 золоту за каждое');
        assert.equal(p.elixirs.length, 2, 'оба вернулись');
    }
    // Level 4: the first free, the second 1 gold (both affordable with 1 gold).
    {
        const { st, p } = back({ alchemy: 4, gold: 1, drinks: 2 });
        assert.deepEqual(st.prompt.price, [0, 0, 1]);
        assert.equal(st.prompt.max, 2);
        const gold = answer(st, 2);
        assert.equal(p.gold, gold - 1, 'первое бесплатно, второе за 1 золото');
        assert.equal(p.elixirs.length, 2, 'оба вернулись');
    }
    // The skill trophy: 4 potions for free. The trophy also grants 2 elixirs in the fight
    // (2 from the scenario + 2 = 4 in hand), and the drink limit equals the skill.
    {
        const { st, p } = back({ alchemy: 4, trophy: true, drinks: 4 });
        assert.deepEqual(st.prompt.price, [0, 0, 0, 0, 0]);
        assert.equal(st.prompt.max, 4, 'трофей — 4 эликсира');
        const gold = answer(st, 4);
        assert.equal(p.gold, gold, 'возврат бесплатный');
        assert.equal(p.elixirs.length, 4, 'все 4 вернулись');
    }
    // Return is governed by the alchemy skill, not a lobby rule.
    assert.equal('elixirReturn' in newGame({ balance: 'alt' }).rules, false);
});

// ---------------------------------------------------------------------------------------------
// Points 10–11: the Cat mulligan and the Manticore reuse
// ---------------------------------------------------------------------------------------------
test('альт: Кошка — последовательный муллиган 3 карты при 4-м уровне «Прыти» + карта в начале битвы', () => {
    const st = newGame({ seed: 11, balance: 'alt', players: [{ name: 'A', school: 'cat' }, { name: 'B', school: 'wolf', bot: 1 }] });
    const p = atFight(st);
    p.skills.spec = 4;                  // 3 муллигана + 1 карта в начале битвы
    p.skills.combat = 1;                // 0 карт «Сражения»
    ok(apply(st, 0, { t: 'fight' }));
    let asks = 0, base = null;
    const r = drive(st, {
        stop: () => st.fight && st.fight.stage === 'witcher' && !st.prompt,
        onPrompt: (pr) => {
            if (pr.op !== 'catMulliganDo') return false;
            asks++;
            if (asks === 1) base = p.hand.length;   // после эффектов монстра, до муллигана
            const before = p.hand.length;
            ok(answerPrompt(st, [p.hand[0]]));   // вернуть первую карту: колода тянется новая
            if (st.prompt && st.prompt.op === 'catMulliganDo') {
                assert.equal(p.hand.length, before, 'рука та же: карта в колоду, новая взята');
            }
            return true;
        },
    });
    assert.equal(r, 'stop');
    assert.equal(asks, 3, '3 муллигана при 4-м уровне специализации');
    assert.equal(p.hand.length, base + 1, 'рука +1: карта «Прыти» IV');
    assert.ok(st.fight.once.spec, '«Прыть» заменена муллиганом');
    // The mulligan is optional: a skip ends the sequence at once.
    const st2 = newGame({ seed: 12, balance: 'alt', players: [{ name: 'A', school: 'cat' }, { name: 'B', school: 'wolf', bot: 1 }] });
    const p2 = atFight(st2);
    p2.skills.spec = 3;
    p2.skills.combat = 1;
    ok(apply(st2, 0, { t: 'fight' }));
    let asks2 = 0;
    assert.equal(drive(st2, {
        stop: () => st2.fight && st2.fight.stage === 'witcher' && !st2.prompt,
        onPrompt: (pr) => {
            if (pr.op !== 'catMulliganDo') return false;
            asks2++;
            ok(answerPrompt(st2, []));           // пропуск
            return true;
        },
    }), 'stop');
    assert.equal(asks2, 1, 'пропуск сразу закрывает муллиган');
});

test('альт: Мантикора тратит заряды использования эликсиров — эликсиры не нужны и не тратятся', () => {
    // The printed effect (damage by spec level), paid with the Alchemy scale.
    const st = fightScenario();
    st.balance = 'alt';
    const p = st.players[0];
    p.school = 'manticore';
    p.skills.spec = 2;                  // II: 1 charge → 1 damage
    p.skills.alchemy = 2;               // 2 charges per battle
    p.skills.defense = 4;
    ok(apply(st, 0, { t: 'fight' }));
    assert.equal(drive(st), 'stop');
    assert.equal(specError(st, p), null, 'заряды есть');
    ok(apply(st, 0, { t: 'elixir', id: p.elixirs[0] }));   // 1 of 2 charges
    assert.equal(st.fight.elixirsUsed, 1);
    const life = st.fight.life.length, elix = p.elixirs.slice();
    ok(apply(st, 0, { t: 'spec' }));
    assert.equal(st.fight.elixirsUsed, 2, 'второй заряд потрачен');
    assert.deepEqual(p.elixirs, elix, 'ни один эликсир не потрачен специализацией');
    assert.equal(st.fight.life.length, life - 1, 'урон печатного эффекта');
    assert.ok(st.log.some(l => /«Быстрый метаболизм» — заряды использования эликсиров −1 \(осталось 0\)/.test(l.t)));
    // No charges left: the remaining potion and the trophy are blocked.
    const r = apply(st, 0, { t: 'elixir', id: p.elixirs[0] });
    assert.ok(!r.ok && /Лимит алхимии/.test(r.err), r.err);
    p.trophies.push({ kind: 'witcher', id: 'manticore', card: 'WITCHER-TROPHY-21' });
    assert.match(activeEffectError(st, p, 'W-manticore'), /заряд/i, 'трофей без зарядов заблокирован');

    // Spec I costs 2 charges; with Alchemy 1 (1 charge) it is unavailable altogether.
    const st2 = fightScenario();
    st2.balance = 'alt';
    const p2 = st2.players[0];
    p2.school = 'manticore';
    p2.skills.spec = 1;
    p2.skills.alchemy = 2;
    ok(apply(st2, 0, { t: 'fight' }));
    assert.equal(drive(st2), 'stop');
    const life2 = st2.fight.life.length, elix2 = p2.elixirs.slice();
    ok(apply(st2, 0, { t: 'spec' }));
    assert.equal(st2.fight.elixirsUsed, 2, 'специализация I уровня: −2 заряда');
    assert.deepEqual(p2.elixirs, elix2, 'эликсиры не тронуты');
    assert.equal(st2.fight.life.length, life2 - 1);
    assert.ok(st2.log.some(l => /−2 \(осталось 0\)/.test(l.t)));
    const st3 = fightScenario();
    st3.balance = 'alt';
    const p3 = st3.players[0];
    p3.school = 'manticore';
    p3.skills.spec = 1;
    p3.skills.alchemy = 1;               // 1 charge — not enough for spec I
    ok(apply(st3, 0, { t: 'fight' }));
    assert.equal(drive(st3), 'stop');
    assert.match(specError(st3, p3), /2 заряда/);

    // The trophy: one charge, the printed 1 damage, no elixir discarded.
    const st4 = fightScenario();
    st4.balance = 'alt';
    const p4 = st4.players[0];
    p4.skills.alchemy = 2;
    p4.trophies.push({ kind: 'witcher', id: 'manticore', card: 'WITCHER-TROPHY-21' });
    ok(apply(st4, 0, { t: 'fight' }));
    assert.equal(drive(st4), 'stop');
    assert.equal(activeEffectError(st4, p4, 'W-manticore'), null, 'заряд есть');
    const life4 = st4.fight.life.length, elix4 = p4.elixirs.slice();
    ok(apply(st4, 0, { t: 'active', key: 'W-manticore' }));
    assert.equal(st4.fight.elixirsUsed, 1, 'трофей: −1 заряд');
    assert.deepEqual(p4.elixirs, elix4, 'эликсир не сброшен');
    assert.equal(st4.fight.life.length, life4 - 1, 'трофей: 1 урон');
    assert.ok(st4.log.some(l => /трофей Мантикоры — заряд использования эликсира −1/.test(l.t)));

    // Classic balance: the printed rule — the unspent elixir is discarded, no charges.
    const c = fightScenario();
    const cp = c.players[0];
    cp.school = 'manticore';
    cp.skills.spec = 2;
    ok(apply(c, 0, { t: 'fight' }));
    assert.equal(drive(c), 'stop');
    const cel = cp.elixirs[0];
    ok(apply(c, 0, { t: 'spec' }));
    assert.equal(drive(c, { stop: () => c.fight && c.fight.stage === 'witcher' && !c.prompt }), 'stop');
    assert.ok(c.elixirDiscard.includes(cel), 'классика: эликсир сброшен как цена');
    assert.equal(c.fight.elixirsUsed, 0, 'классика: заряды не тратятся');
    assert.ok(!cp.elixirs.includes(cel));
});

test('альт: улучшенная Пурга разрешает одну карту без связки в любом месте комбинации', () => {
    const st = fightScenario();
    st.balance = 'alt';
    const p = st.players[0];
    ok(apply(st, 0, { t: 'fight' }));
    assert.equal(drive(st), 'stop');
    const f = st.fight;
    f.cur.blizzard = true;
    f.cur.blizzardAny = true;
    // A → B without a link, B → C with a link.
    const all = Object.values(CARDS).filter(c => !c.burn);
    let A = null, B = null, C = null;
    outer: for (const x of all) for (const y of all) {
        if (x.id === y.id || linkIndex(x, y) >= 0) continue;
        for (const z of all) {
            if (z.id === y.id || z.id === x.id) continue;
            if (linkIndex(y, z) >= 0) { A = x; B = y; C = z; break outer; }
        }
    }
    assert.ok(A, 'нашли тройку карт');
    p.hand = [A.id, B.id, C.id];
    assert.equal(comboError(st, p, [A.id, B.id], { freeAt: 1 }), null, 'классическая позиция — последняя');
    assert.equal(comboError(st, p, [A.id, B.id, C.id], { freeAt: 1 }), null, 'свободная карта в середине');
    assert.ok(comboError(st, p, [A.id, B.id, C.id], { freeAt: 2 }), 'вторая неподходящая карта — ошибка');
    assert.ok(comboError(st, p, [A.id, B.id, C.id]), 'без свободной карты — ошибка');
    // The printed effect still only frees the last card.
    f.cur.blizzardAny = false;
    assert.equal(comboError(st, p, [A.id, B.id], { freeAt: 1 }), null);
    assert.ok(comboError(st, p, [A.id, B.id, C.id], { freeAt: 1 }), 'без улучшения середина не свободна');
});

// ---------------------------------------------------------------------------------------------
// Points 12–13: the mage renames and Dagon's trophy
// ---------------------------------------------------------------------------------------------
test('альт: чародеи видят «алхимические составы» и «глифы» с новыми именами', () => {
    const st = createGame({ seed: 6, exp: ['mages'], balance: 'alt', players: [{ name: 'M', school: 'alzur' }, { name: 'W', school: 'wolf', bot: 1 }] });
    const mage = st.players[0], witcher = st.players[1];
    assert.equal(potionName(st, mage, 'POTION-01#3'), 'Состав на основе Рубедо');
    assert.equal(potionName(st, mage, 'POTION-02'), 'Состав на основе Нигредо');
    assert.equal(potionName(st, mage, 'POTION-03'), 'Состав на основе Вермильона');
    assert.equal(potionName(st, mage, 'POTION-04'), 'Состав на основе Фульгуры');
    assert.equal(potionName(st, mage, 'POTION-05'), 'Состав на основе Каэлума');
    assert.equal(potionName(st, mage, 'POTION-06'), 'Состав на основе Эфира');
    assert.equal(potionName(st, mage, 'POTION-07'), 'Состав на основе Ребиса');
    assert.equal(mutagenName(st, mage, 'MUT-01'), 'Руна Даждьбог');
    assert.equal(mutagenName(st, mage, 'MUT-13'), 'Руна Даждьбог');
    assert.equal(mutagenName(st, mage, 'MUT-08'), 'Руна Стрибог');
    assert.equal(mutagenName(st, mage, 'MUT-12'), 'Руна Стрибог');
    // Witchers and the classic balance keep the printed names.
    assert.equal(potionName(st, witcher, 'POTION-01#3'), 'Ласточка');
    assert.equal(mutagenName(st, witcher, 'MUT-01'), 'Красный мутаген');
    const cls = createGame({ seed: 6, exp: ['mages'], players: [{ name: 'M', school: 'alzur' }] });
    assert.equal(potionName(cls, cls.players[0], 'POTION-01'), 'Ласточка');
    assert.equal(mutagenName(cls, cls.players[0], 'MUT-01'), 'Красный мутаген');
});

test('альт: чародей видит глифы вместо мутагенов при отказе от рецепта', () => {
    const st = newGame({ seed: 22, exp: TRAIL_ALL, balance: 'alt', players: [{ name: 'M', school: 'alzur' }] });
    push(st, { op: 'raiseSkill', seat: 0, skill: 'alchemy', why: 'тест' });
    run(st);
    assert.equal(st.prompt?.skipLabel, 'Взять руны вместо рецепта');
});

test('альт: трофей Дагона двигает жетон трофеев и в обычном режиме, и в Легендарной охоте', () => {
    const mk = (balance, exp = ['skellige']) => newGame({ seed: 3, exp, balance, players: [{ name: 'A', school: 'wolf' }, { name: 'B', school: 'cat', bot: 1 }] });
    const win = (st) => {
        const p = st.players[0];
        const f = { over: 'win', life: [], sk: 'dagon', seat: 0 };
        const before = p.track;
        skConsequences(st, f, p, MONSTER.DAGON);
        run(st);
        while (st.prompt) ok(answerPrompt(st));   // дар Дагона, возможное истощение
        return before;
    };
    const alt = mk('alt');
    const beforeAlt = win(alt);
    const pa = alt.players[0];
    assert.equal(pa.track, beforeAlt + 1, 'жетон трофеев двигается');
    assert.ok(pa.trophies.some(t => t.kind === 'monster' && t.id === 'DAGON'), 'трофей Дагона получен');
    // The legend armor track counts it too.
    const leg = mk('alt', ['skellige', 'legendary', 'legendary:mon:golem']);
    assert.ok(leg.legend, 'Легендарная охота собрана');
    const beforeLeg = win(leg);
    assert.equal(leg.players[0].track, beforeLeg + 2, 'в Легендарной охоте трофей Дагона засчитан дважды');
    assert.ok(leg.log.some(l => /трофей Дагона в Легендарной охоте засчитан дважды/.test(l.t)));
    // The cap: from the third division the second trophy would be wasted — it stops at the top.
    const cap = mk('alt', ['skellige', 'legendary', 'legendary:mon:golem']);
    cap.players[0].track = 3;
    win(cap);
    assert.equal(cap.players[0].track, 4, 'потолок шкалы: выше деления 4 не поднимается');
    // Classic: the printed gift still moves nothing.
    const cls = mk('classic');
    const beforeCls = win(cls);
    const pc = cls.players[0];
    assert.equal(pc.track, beforeCls, 'в классике трофея нет');
    assert.ok(!pc.trophies.some(t => t.id === 'DAGON'));
});

// ---------------------------------------------------------------------------------------------
// A full bot game under the alternative balance
// ---------------------------------------------------------------------------------------------
test('альт: партия ботов доходит до конца на альтернативном балансе', () => {
    const { state, steps } = playGame({
        players: 3, seed: 5, balance: 'alt', maxSteps: 30000,
        exp: ['trail', 'trail:bombs', 'trail:manticore', 'trail:mutagens', 'trail:unique', 'trail:masters'],
    });
    assert.ok(steps > 100, 'партия пошла');
    assert.equal(state.balance, 'alt');
    assert.equal(state.stage, 'over', 'партия доходит до конца (не «дошла бы до конца, если бы»)');
});

// ---------------------------------------------------------------------------------------------
// Alternative balance: «Кладбищенская баба» — два эликсира из трёх просмотренных.
// ---------------------------------------------------------------------------------------------
test('альт. баланс: трофей Кладбищенской бабы берёт 2 эликсира из 3, остальные уходят под низ колоды', () => {
    for (const [balance, take] of [['classic', 1], ['alt', 2]]) {
        const st = createGame({ seed: 7, balance, players: [{ name: 'Я', school: 'wolf' }] });
        run(st);
        const p = st.players[0];
        p.trophies.push({ kind: 'monster', id: 'MON-25' });
        const shown = st.elixirDeck.slice(0, 3);
        const before = p.elixirs.length;
        push(st, { op: 'gainElixir', seat: 0, n: 1 });
        run(st);
        const pr = st.prompt;
        assert.ok(pr && pr.op === 'elixirLook3Done', `${balance}: трофей смотрит 3 эликсира`);
        assert.equal(pr.min, take, `${balance}: берут ${take} из трёх`);
        assert.deepEqual(pr.ids.slice().sort(), shown.slice().sort());
        apply(st, 0, { t: 'answer', ids: pr.ids.slice(0, take) });
        run(st);
        assert.equal(p.elixirs.length, before + take, `${balance}: взято ${take}`);
        const rest = shown.filter(e => !pr.ids.slice(0, take).includes(e));
        assert.deepEqual(st.elixirDeck.slice(-rest.length).sort(), rest.slice().sort(), `${balance}: остальные — под низ колоды`);
    }
});

test('альт. баланс: у Кошки нет кнопки «Прыть» — муллиган идёт сам в начале битвы', () => {
    // specError is the only thing that makes the specialization button clickable: in the alternative
    // balance the Cat's ability is the automatic mulligan, so the button never becomes available.
    const cat = { seat: 0, school: 'cat', skills: { spec: 2, combat: 1 }, deck: ['W-A-01'], hand: [], elixirs: [] };
    const fight = (balance) => ({ balance, solo: true, players: [cat], fight: { stage: 'witcher', seat: 0, wTurns: 1, once: {} } });
    assert.match(String(specError(fight('alt'), cat) || ''), /муллиган/i, 'кнопка объясняет, что способность срабатывает сама');
    assert.equal(specError(fight('classic'), cat), null, 'в обычном балансе «Прыть» остаётся кнопкой');
    const used = fight('alt');
    used.fight.once.spec = true;             // the mulligan already fired at the start of the fight
    assert.match(String(specError(used, cat) || ''), /муллиган/i, 'и после срабатывания — то же объяснение');
});

