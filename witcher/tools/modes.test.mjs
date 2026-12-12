// Lobby game modes and house rules: «Кастомная игра» / «Игра на MMR» (all rules forced on).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, apply } from '../shared/engine/core.mjs';
import { normalizeRules, normalizeLobbyExp, HOUSE_RULES } from '../shared/data/rules-data.mjs';
import { viewFor } from '../shared/view.mjs';
import { fightScenario } from './scenarios.mjs';

test('обязательные дополнения всегда включены; легендарная охота по умолчанию включена, а в MMR принудительна', () => {
    const custom = normalizeLobbyExp(['legendary'], 'custom');
    for (const id of ['trail', 'trail:bombs', 'trail:manticore', 'trail:troll', 'trail:mutagens', 'trail:unique', 'trail:masters', 'trail:vuln', 'ciri', 'mages', 'mages:koshchei', 'skellige', 'skellige:siren', 'legendary']) assert.ok(custom.includes(id), id);
    assert.ok(!normalizeLobbyExp([], 'custom').includes('legendary'), 'хост может отключить в кастомной игре');
    assert.ok(normalizeLobbyExp([], 'mmr').includes('legendary'), 'MMR включает охоту, даже если клиент её не прислал');
});

test('режимы: в игре на MMR все правила стола включены, в кастомной — как выбрано', () => {
    const mmr = normalizeRules('mmr', { elixirReturn: false });
    assert.equal(mmr.mode, 'mmr');
    for (const r of HOUSE_RULES) assert.equal(mmr.rules[r.id], true, r.id);
    const c = normalizeRules('custom', { openEvents: true });
    assert.deepEqual(c.rules, { bombs: false, openEvents: true });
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
    assert.ok(apply(st, 0, { t: 'elixir', id: p.elixirs[0] }).ok);
    let guard = 0, seen = false;
    while ((st.fight || st.prompt) && guard++ < 300) {
        if (st.prompt) { if (st.prompt.ui === 'elixirReturn' || st.prompt.ui === 'elixirBack') seen = true; const pr = st.prompt; apply(st, pr.seat, pr.kind === 'choice' ? { t: 'answer', choice: pr.options.find(o => !o.disabled).id } : { t: 'answer', ids: pr.ids.slice(0, pr.min) }); continue; }
        if (st.fight && st.fight.stage === 'witcher') apply(st, 0, { t: 'combo', ids: p.hand.slice(0, 1) }); else break;
    }
    assert.equal(seen, false);
});
