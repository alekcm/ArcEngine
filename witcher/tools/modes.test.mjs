// Lobby game modes and house rules: «Кастомная игра» / «Игра на MMR» (all rules forced on).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, apply, actingSeat, options } from '../shared/engine/core.mjs';
import { normalizeRules, normalizeLobbyExp, HOUSE_RULES } from '../shared/data/rules-data.mjs';
import { viewFor } from '../shared/view.mjs';
import { botCommand } from '../shared/bots.mjs';
import { fightScenario } from './scenarios.mjs';

test('обязательные дополнения всегда включены; легендарная охота по умолчанию включена, а в MMR принудительна', () => {
    const custom = normalizeLobbyExp(['legendary'], 'custom');
    for (const id of ['trail', 'trail:bombs', 'trail:manticore', 'trail:troll', 'trail:mutagens', 'trail:unique', 'trail:masters', 'trail:vuln', 'ciri', 'mages', 'mages:koshchei', 'skellige', 'legendary']) assert.ok(custom.includes(id), id);
    assert.ok(!normalizeLobbyExp([], 'custom').includes('legendary'), 'хост может отключить в кастомной игре');
    assert.ok(normalizeLobbyExp([], 'mmr').includes('legendary'), 'MMR включает охоту, даже если клиент её не прислал');
    assert.ok(!normalizeLobbyExp(['legendary', 'legendary:A'], 'mmr').includes('legendary:A'), 'MMR фиксирует стандартный вариант охоты');
});

test('режимы: в игре на MMR все правила стола включены, в кастомной — как выбрано', () => {
    const mmr = normalizeRules('mmr', { elixirReturn: false });
    assert.equal(mmr.mode, 'mmr');
    for (const r of HOUSE_RULES) assert.equal(mmr.rules[r.id], true, r.id);
    const c = normalizeRules('custom', { openEvents: true });
    assert.deepEqual(c.rules, { openEvents: true });
    assert.equal(normalizeRules('нет такого').mode, 'custom');
    const st = createGame({ seed: 3, players: [{ name: 'A', school: 'wolf' }], mode: 'mmr' });
    assert.equal(viewFor(st, 0).mode, 'mmr');
    assert.equal(viewFor(st, 0).rules.openEvents, true);
});

test('классический баланс не предлагает настраиваемый возврат эликсиров', () => {
    const st = fightScenario();
    st.rules = { elixirReturn: true };
    assert.equal('elixirReturn' in normalizeRules('custom', st.rules).rules, false);
});

// Without the house rule (and in classic balance) nothing is offered after the battle:
// no elixirReturn and no skill-based elixirBack — that table belongs to the alternative balance.
test('без правила возврата после битвы ничего не предлагается', () => {
    const st = fightScenario();
    const p = st.players[0];
    assert.ok(apply(st, 0, { t: 'fight' }).ok);
    const elixir = p.elixirs[0];
    const drank = apply(st, 0, { t: 'elixir', id: elixir });
    assert.ok(drank.ok, drank.err);
    assert.ok(st.fight.usedElixirs.includes(elixir), 'эликсир действительно использован в этой битве');
    let guard = 0, seen = false;
    while ((st.fight || st.prompt) && guard++ < 300) {
        if (st.prompt) {
            if (st.prompt.ui === 'elixirReturn' || st.prompt.ui === 'elixirBack') seen = true;
            const pr = st.prompt;
            const r = apply(st, pr.seat, pr.kind === 'choice' ? { t: 'answer', choice: pr.options.find(o => !o.disabled).id } : { t: 'answer', ids: pr.ids.slice(0, pr.min) });
            assert.ok(r.ok, r.err);
            continue;
        }
        const seat = actingSeat(st);
        if (seat === 0 && st.fight?.stage === 'witcher') {
            const r = apply(st, 0, { t: 'combo', ids: p.hand.slice(0, 1) });
            assert.ok(r.ok, r.err);
        } else if (seat != null) {
            const r = apply(st, seat, botCommand(viewFor(st, seat), { options: options(st, seat) }));
            assert.ok(r.ok, r.err);
        } else break;
    }
    assert.equal(st.fight, null, 'цикл действительно довёл битву до конца');
    assert.equal(st.prompt, null, 'после битвы запросы разрешены');
    assert.equal(seen, false);
});
