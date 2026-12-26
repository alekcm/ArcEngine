import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../shared/engine/setup.mjs';
import { answer, run } from '../shared/engine/core.mjs';
import { viewFor } from '../shared/view.mjs';

function finale() {
    const s = createGame({ rules: 'original', enemySet: 'redux', seed: 'public-final-check', ui: { finalDraw: true },
        players: [{ name: 'Анна', charId: 'soldier' }, { name: 'Борис', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.resume = null; s.result = null; s.shipDestroyed = true;
    const p = s.players[0];
    const regular = [...p.hand, ...p.deck].filter(c => !c.startsWith('contam#')).slice(0, 2);
    p.hand = []; p.deck = [...regular, 'contam#final-a', 'contam#final-b']; p.discard = [];
    s.secret.contamInfected['contam#final-a'] = true;
    s.secret.contamInfected['contam#final-b'] = true;
    p.larva = true;
    for (const player of s.players) { player.objectives = [player.objectives[0]]; player.objective = player.objectives[0]; }
    s.queue.push({ op: 'game.end' }); run(s);
    return s;
}

test('table final check waits for the player and reveals selected contamination only at the end', () => {
    const s = finale(), p = s.players[0];
    assert.equal(s.prompt.kind, 'finalNotice');
    assert.match(s.prompt.text, /Личинка: есть/);
    // the client stages the verdict panel from structured data, not from parsing that sentence
    const noticeView = viewFor(s, 1).prompt;
    assert.equal(noticeView.parasite.label, 'Личинка');
    assert.equal(noticeView.parasite.value, 'есть');
    assert.equal(noticeView.parasite.tone, 'danger');
    assert.equal(viewFor(s, 0).prompt.parasite.value, 'есть', 'the checked player sees the same verdict');
    assert.equal(viewFor(s, 0).prompt.mine, true);
    assert.equal(p.status, 'active', 'no death is announced before the player draws');
    assert.equal(s.log.some(l => /погибает|ЗАРАЖЁН/.test(l.text)), false);

    assert.equal(answer(s, p.id, s.prompt.id, 'continue'), true);
    assert.equal(s.prompt.kind, 'finalDraw');
    assert.equal(viewFor(s, 1).prompt.waiting, true);
    assert.equal(viewFor(s, 1).prompt.revealed.length, 0, 'observers see the public draw panel, but no unpulled cards');

    const shown = [];
    while (s.prompt?.kind === 'finalDraw') {
        assert.equal(answer(s, p.id, s.prompt.id, 'draw'), true);
        const seen = viewFor(s, 1).prompt;
        shown.push(...seen.revealed.slice(shown.length).map(c => c.contam));
    }
    assert.equal(s.prompt.kind, 'finalReveal', 'the full set remains on the table before the result is resolved');
    assert.deepEqual(shown, [false, false, true, true], 'all ordinary cards are exposed before contamination');
    assert.equal(p.status, 'active', 'death is not resolved before the player confirms the revealed set');
    assert.equal(answer(s, p.id, s.prompt.id, 'resolve'), true);
    assert.equal(p.status, 'dead', 'death is resolved only after all four cards have actually been pulled');
    assert.ok(s.log.some(l => /финальной проверке заражения/.test(l.text)));
    assert.equal(s.prompt.kind, 'finalNotice', 'the next survivor gets their own turn to resolve the climax');
    assert.equal(s.prompt.player, 1);
});

test('interactive finale reaches completion for each expansion creature set', () => {
    const cases = [
        { rules: 'redux', enemySet: 'redux' },
        { rules: 'original', enemySet: 'chytrids' },
        { rules: 'original', enemySet: 'carnomorphs' },
        { rules: 'original', enemySet: 'voidseeders' },
    ];
    for (const cfg of cases) {
        const s = createGame({ ...cfg, seed: 'final-variant-' + cfg.enemySet, ui: { finalDraw: true }, players: [{ name: 'Тестер', charId: 'soldier' }] });
        s.queue = []; s.prompt = null; s.resume = null; s.shipDestroyed = true;
        const p = s.players[0]; p.objectives = [p.objectives[0]]; p.objective = p.objectives[0];
        const normal = [...p.hand, ...p.deck].find(c => !c.startsWith('contam#'));
        p.hand = []; p.discard = []; p.deck = [normal, 'contam#variant']; s.secret.contamInfected['contam#variant'] = true;
        if (cfg.enemySet === 'chytrids') p.chySpore = true;
        else if (cfg.enemySet === 'carnomorphs') { p.mutationCard = s.mutationDeck.shift(); p.mutationMarkers = 2; }
        else if (cfg.enemySet === 'voidseeders') p.madness = 4;
        else p.larva = true;
        s.queue.push({ op: 'game.end' }); run(s);
        let guard = 0;
        while (!s.result && guard++ < 40) {
            const pr = s.prompt;
            assert.ok(pr, cfg.enemySet + ' must keep the finale interactive');
            const choice = pr.kind === 'finalNotice' ? 'continue' : pr.kind === 'finalDraw' ? 'draw'
                : pr.kind === 'finalReveal' ? 'resolve' : pr.kind === 'choice' ? pr.options[0].id : 'ok';
            assert.equal(answer(s, pr.player, pr.id, choice), true, cfg.enemySet + ' accepts its finale action');
        }
        assert.ok(s.result, cfg.enemySet + ' completes its final check and results');
    }
});

test('surprise outcome and exploration token announcements are recorded as public UI events', async () => {
    const { surpriseAttack } = await import('../shared/engine/surprise.mjs');
    const s = createGame({ seed: 'public-cues', players: [{ name: 'Анна', charId: 'soldier' }] });
    const p = s.players[0]; p.hand = [];
    const it = { uid: 'cue-alien', type: 'adult' };
    s.intruders[it.uid] = it;
    assert.equal(surpriseAttack(s, it, p, 3), true);
    assert.equal(s.surpriseNotice.attack, true);
    assert.equal(s.surpriseNotice.text, 'ВНЕЗАПНАЯ АТАКА');
});
