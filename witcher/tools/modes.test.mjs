// Lobby game modes and house rules: «Кастомная игра» / «Игра на MMR» (all rules forced on).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, apply } from '../shared/engine/core.mjs';
import { normalizeRules, HOUSE_RULES } from '../shared/data/rules-data.mjs';
import { viewFor } from '../shared/view.mjs';
import { fightScenario } from './scenarios.mjs';

const ok = (r) => assert.ok(r.ok, r.err);

test('режимы: в игре на MMR все правила стола включены, в кастомной — как выбрано', () => {
    const mmr = normalizeRules('mmr', { elixirReturn: false });
    assert.equal(mmr.mode, 'mmr');
    for (const r of HOUSE_RULES) assert.equal(mmr.rules[r.id], true, r.id);
    const c = normalizeRules('custom', { openEvents: true });
    assert.deepEqual(c.rules, { elixirReturn: false, bombs: false, openEvents: true });
    assert.equal(normalizeRules('нет такого').mode, 'custom');
    const st = createGame({ seed: 3, players: [{ name: 'A', school: 'wolf' }], mode: 'mmr' });
    assert.equal(viewFor(st, 0).mode, 'mmr');
    assert.equal(viewFor(st, 0).rules.openEvents, true);
});

test('правило «Возврат эликсиров»: после битвы выпитый эликсир возвращается за 1 золото', () => {
    const st = fightScenario();
    st.rules = { elixirReturn: true };
    const p = st.players[0];
    p.gold = 3;
    assert.ok(apply(st, 0, { t: 'fight' }).ok);
    const el = p.elixirs[0];
    assert.ok(apply(st, 0, { t: 'elixir', id: el }).ok);
    // Finish the fight quickly: the witcher passes until the fight ends.
    let guard = 0;
    while (st.fight && guard++ < 200) {
        if (st.prompt) { const pr = st.prompt; apply(st, pr.seat, pr.kind === 'choice' ? { t: 'answer', choice: pr.options.find(o => !o.disabled).id } : { t: 'answer', ids: pr.ids.slice(0, pr.min) }); continue; }
        if (st.fight.stage === 'witcher') apply(st, 0, { t: 'combo', ids: p.hand.slice(0, 1) });
    }
    while (st.prompt && st.prompt.ui !== 'elixirReturn' && guard++ < 260) { const pr = st.prompt; apply(st, pr.seat, pr.kind === 'choice' ? { t: 'answer', choice: pr.options.find(o => !o.disabled).id } : { t: 'answer', ids: pr.ids.slice(0, pr.min) }); }
    assert.equal(st.prompt && st.prompt.ui, 'elixirReturn', 'после битвы предложен возврат');
    assert.deepEqual(st.prompt.ids, [el]);
    const gold = p.gold;
    assert.ok(apply(st, 0, { t: 'answer', ids: [el] }).ok);
    assert.ok(p.elixirs.includes(el));
    assert.equal(p.gold, gold - 1);
});

// The house rule «Возврат эликсиров за 1 золото» is off by default: no elixirReturn prompt —
// the skill table (elixirBack) may still appear, it is a different offer.
test('без правила возврата после битвы не предлагается возврат по правилу стола', () => {
    const st = fightScenario();
    const p = st.players[0];
    assert.ok(apply(st, 0, { t: 'fight' }).ok);
    assert.ok(apply(st, 0, { t: 'elixir', id: p.elixirs[0] }).ok);
    let guard = 0, seen = false;
    while ((st.fight || st.prompt) && guard++ < 300) {
        if (st.prompt) { if (st.prompt.ui === 'elixirReturn') seen = true; const pr = st.prompt; apply(st, pr.seat, pr.kind === 'choice' ? { t: 'answer', choice: pr.options.find(o => !o.disabled).id } : { t: 'answer', ids: pr.ids.slice(0, pr.min) }); continue; }
        if (st.fight && st.fight.stage === 'witcher') apply(st, 0, { t: 'combo', ids: p.hand.slice(0, 1) }); else break;
    }
    assert.equal(seen, false);
});

// The classic skill table: level 1 — 1 for 2 gold, level 2 — 1 for 1, level 3 — 2 for 1 each,
// level 4 — 2, the first free; the skill trophy — 4 for free.
test('классика: возврат после битвы по навыку Алхимии', () => {
    /** Fight through to the after-battle return prompt (null — nothing was offered). */
    const driveToBack = (st) => {
        const p0 = st.players[0];
        let guard = 0;
        while ((st.fight || st.prompt) && guard++ < 400) {
            if (st.prompt && st.prompt.ui === 'elixirBack') return st.prompt;
            if (st.prompt) { const pr = st.prompt; apply(st, pr.seat, pr.kind === 'choice' ? { t: 'answer', choice: pr.options.find(o => !o.disabled).id } : { t: 'answer', ids: pr.ids.slice(0, Math.max(1, pr.min)) }); continue; }
            if (st.fight && st.fight.stage === 'witcher') apply(st, 0, { t: 'combo', ids: p0.hand.slice(0, 1) }); else break;
        }
        return null;
    };
    const answerBack = (st, ids) => {
        const pr = st.prompt;
        assert.ok(pr && pr.ui === 'elixirBack', 'предлагается возврат');
        ok(apply(st, pr.seat, { t: 'answer', ids }));
    };

    // Level 1: 1 elixir for 2 gold.
    const s1 = fightScenario();
    const p1 = s1.players[0];
    p1.skills.alchemy = 1;
    assert.ok(apply(s1, 0, { t: 'fight' }).ok);
    assert.ok(apply(s1, 0, { t: 'elixir', id: p1.elixirs[0] }).ok);
    const pr1 = driveToBack(s1);
    assert.ok(pr1 && pr1.ui === 'elixirBack', 'алхимия 1 — возврат предлагается');
    assert.deepEqual(pr1.price, [0, 2]);
    assert.equal(pr1.max, 1);
    const g1 = p1.gold;
    answerBack(s1, [pr1.ids[0]]);
    assert.equal(p1.gold, g1 - 2, '2 золота за эликсир');
    assert.equal(p1.elixirs.length, 2, 'эликсир вернулся в руку');

    // Level 2 (the scenario default): 1 elixir for 1 gold.
    const st = fightScenario();
    const p = st.players[0];
    p.gold = 2;
    assert.ok(apply(st, 0, { t: 'fight' }).ok);
    assert.ok(apply(st, 0, { t: 'elixir', id: p.elixirs[0] }).ok);
    const pr = driveToBack(st);
    assert.ok(pr && pr.ui === 'elixirBack', 'алхимия 2 — возврат предлагается');
    assert.deepEqual(pr.price, [0, 1]);
    assert.equal(pr.max, 1);
    const g2 = p.gold;
    answerBack(st, [pr.ids[0]]);
    assert.equal(p.gold, g2 - 1, '1 золото за эликсир');
    assert.equal(p.elixirs.length, 2, 'эликсир вернулся в руку');

    // Level 4: 2 elixirs, the first free and the second 1 gold.
    const s4 = fightScenario();
    const p4 = s4.players[0];
    p4.skills.alchemy = 4;
    p4.gold = 1;
    p4.elixirs = ['POTION-01#1', 'POTION-02#2'];
    assert.ok(apply(s4, 0, { t: 'fight' }).ok);
    assert.ok(apply(s4, 0, { t: 'elixir', id: p4.elixirs[0] }).ok);
    assert.ok(apply(s4, 0, { t: 'elixir', id: p4.elixirs[0] }).ok);
    const pr4 = driveToBack(s4);
    assert.ok(pr4 && pr4.ui === 'elixirBack', 'алхимия 4 — возврат предлагается');
    assert.deepEqual(pr4.price, [0, 0, 1]);
    assert.equal(pr4.max, 2);
    const g4 = p4.gold;
    answerBack(s4, pr4.ids.slice(0, 2));
    assert.equal(p4.gold, g4 - 1, 'первое бесплатно, второе за 1 золото');
    assert.equal(p4.elixirs.length, 2, 'оба эликсира вернулись');

    // The skill trophy: 4 elixirs for free (the trophy itself grants 2 elixirs in the fight —
    // 2 from the scenario + 2 = 4 in hand).
    const s5 = fightScenario();
    const p5 = s5.players[0];
    p5.trophies.push({ kind: 'skill', id: 'SKILL-ALCHEMY#1' });
    p5.skills.alchemy = 4;   // the per-fight drink limit equals the skill — 4 drinks are legal
    assert.ok(apply(s5, 0, { t: 'fight' }).ok);
    assert.equal(p5.elixirs.length, 4, 'трофей дарит 2 эликсира');
    for (let i = 0; i < 4; i++) {
        assert.ok(apply(s5, 0, { t: 'elixir', id: p5.elixirs[0] }).ok, `эликсир ${i}`);
        // Some potions ask a question of their own (e.g. Петри) — answer it before the next drink.
        let g = 0;
        while (s5.prompt && g++ < 20) { const pr = s5.prompt; apply(s5, pr.seat, pr.kind === 'choice' ? { t: 'answer', choice: pr.options.find(o => !o.disabled).id } : { t: 'answer', ids: pr.ids.slice(0, Math.max(1, pr.min)) }); }
    }
    const pr5 = driveToBack(s5);
    assert.ok(pr5 && pr5.ui === 'elixirBack', 'трофей навыка — возврат предлагается');
    assert.deepEqual(pr5.price, [0, 0, 0, 0, 0]);
    assert.equal(pr5.max, 4, 'трофей — 4 эликсира');
    const g5 = p5.gold;
    answerBack(s5, pr5.ids.slice(0, 4));
    assert.equal(p5.gold, g5, 'возврат бесплатный');
    assert.equal(p5.elixirs.length, 4, 'все 4 вернулись');
});
