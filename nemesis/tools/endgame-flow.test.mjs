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
    let draws = 0;
    while (s.prompt?.kind === 'finalDraw') {
        draws++;
        assert.equal(answer(s, p.id, s.prompt.id, 'draw'), true);
        const seen = viewFor(s, 1).prompt;
        shown.push(...seen.revealed.slice(shown.length).map(c => c.contam));
    }
    assert.equal(draws, 3, 'the third card is contamination: the fourth is turned over automatically, the outcome is already sealed');
    assert.equal(s.prompt.kind, 'finalReveal', 'the full set remains on the table before the result is resolved');
    assert.equal(s.prompt.autoRevealed, true, 'the reveal prompt knows the pile was auto-turned');
    assert.deepEqual(shown, [false, false, true, true], 'all ordinary cards are exposed before contamination');
    assert.equal(p.status, 'active', 'death is not resolved before the player confirms the revealed set');
    assert.equal(answer(s, p.id, s.prompt.id, 'resolve'), true);
    assert.equal(p.status, 'dead', 'death is resolved only after all four cards have actually been pulled');
    assert.ok(s.log.some(l => /финальной проверке заражения/.test(l.text)));
    // A dead Character is offered the Intruders (original p. 27): decline so the finale can finish.
    if (s.prompt && s.prompt.player === p.id) {
        assert.match(s.prompt.title, /Возглавить Чужих/);
        assert.equal(answer(s, p.id, s.prompt.id, 'no'), true);
    }
    // Boris carries no larva and no contamination cards: his check is already over, the draw
    // phase passes him silently — no 'start the check' notice may follow a finished check.
    assert.ok(s.result, 'the clean second survivor finishes the finale without a second notice');
    assert.equal(s.players[1].status, 'active', 'Boris survived his final check');
    assert.ok(s.log.some(l => /финальная проверка пройдена — личинки нет/.test(l.text)), 'his silent pass is logged');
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
            const choice = pr.kind === 'finalNotice' || pr.kind === 'finalScanResult' ? 'continue'
                : pr.kind === 'finalScan' ? 'flip' : pr.kind === 'finalDraw' ? 'draw'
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

function answerFinalPrompt(s) {
    const pr = s.prompt;
    if (!pr) return false;
    const choice = pr.kind === 'finalNotice' || pr.kind === 'finalScanResult' ? 'continue'
        : pr.kind === 'finalScan' ? 'flip'
        : pr.kind === 'finalDraw' ? 'draw'
        : pr.kind === 'finalReveal' ? 'resolve'
        : pr.kind === 'choice' ? pr.options[0].id : 'ok';
    return answer(s, pr.player, pr.id, choice);
}
function driveFinale(s, guardMax = 80) {
    const kinds = [];
    let guard = 0;
    while (!s.result && guard++ < guardMax) {
        assert.ok(s.prompt, 'the finale keeps prompting until the result');
        const kind = s.prompt.kind;
        kinds.push(kind);
        assert.equal(answerFinalPrompt(s), true, kind + ' accepts its answer');
    }
    assert.ok(s.result, 'the finale reaches a result');
    return kinds;
}
function cleanDeckOf(player) {
    const normals = [...player.hand, ...player.deck, ...player.discard].filter(c => !c.startsWith('contam#'));
    player.hand = []; player.discard = []; player.deck = normals;
}

test('public contamination scan comes before the draw and places the larva', () => {
    const s = createGame({ rules: 'original', enemySet: 'redux', seed: 'public-scan', ui: { finalDraw: true },
        players: [{ name: 'Анна', charId: 'soldier' }, { name: 'Борис', charId: 'scout' }] });
    s.queue = []; s.prompt = null; s.resume = null; s.result = null; s.shipDestroyed = true;
    const p = s.players[0];
    const normals = [...p.hand, ...p.deck].filter(c => !c.startsWith('contam#')).slice(0, 2);
    p.hand = []; p.discard = []; p.deck = [...normals, 'contam#scan-a', 'contam#scan-b'];
    s.secret.contamInfected['contam#scan-a'] = true;
    s.secret.contamInfected['contam#scan-b'] = false;
    p.larva = false;
    cleanDeckOf(s.players[1]);
    for (const player of s.players) { player.objectives = [player.objectives[0]]; player.objective = player.objectives[0]; }
    s.queue.push({ op: 'game.end' }); run(s);

    // Phase 1 for the whole table first: Anna has no larva, so her contamination cards are
    // scanned publicly, one flip at a time — before any eclosion draw is offered.
    assert.equal(s.prompt.kind, 'finalScan');
    assert.equal(s.prompt.player, 0);
    assert.equal(s.prompt.count, 2);
    assert.equal(viewFor(s, 1).prompt.revealed.length, 0, 'face-down cards stay hidden from observers');
    assert.equal(viewFor(s, 1).prompt.revealed.some(c => 'infected' in c && c.infected), false);

    const flipped = [];
    while (s.prompt?.kind === 'finalScan') {
        assert.equal(answer(s, 0, s.prompt.id, 'flip'), true);
        const seen = viewFor(s, 1).prompt;
        flipped.push(...seen.revealed.slice(flipped.length).map(c => c.infected));
    }
    assert.deepEqual(flipped.slice().sort(), [false, true], 'both scan results are public: one infected, one clean');
    assert.equal(s.prompt.kind, 'finalScanResult');
    assert.equal(s.prompt.found, 1);
    assert.equal(p.larva, false, 'the larva is placed when the scan result is accepted, not mid-scan');

    assert.equal(answer(s, 0, s.prompt.id, 'continue'), true);
    assert.equal(p.larva, true, 'the infected card found in the scan has now placed a larva');
    assert.equal(s.prompt.kind, 'finalNotice', 'only now does the eclosion draw phase begin');
    assert.match(s.prompt.text, /Личинка: есть/);

    const kinds = driveFinale(s);
    assert.ok(kinds.includes('finalReveal'));
    assert.equal(p.status, 'dead', 'two normal + two contamination drawn: eclosion kills at the resolve');
    assert.ok(s.log.some(l => /проверка заражения — заражённых карт 1 из 2: поставлена личинка/.test(l.text)));
});

test('carnomorph scan without a mutation card grants the mutation, then the draw phase runs', () => {
    const s = createGame({ rules: 'redux', enemySet: 'carnomorphs', seed: 'carno-scan', ui: { finalDraw: true },
        players: [{ name: 'Анна', charId: 'soldier' }] });
    s.queue = []; s.prompt = null; s.resume = null; s.result = null; s.shipDestroyed = true;
    const p = s.players[0];
    p.mutationCard = null; p.mutationMarkers = 1;
    const normals = [...p.hand, ...p.deck].filter(c => !c.startsWith('contam#')).slice(0, 2);
    p.hand = []; p.discard = []; p.deck = [...normals, 'contam#carno-a'];
    s.secret.contamInfected['contam#carno-a'] = true;
    p.objectives = [p.objectives[0]]; p.objective = p.objectives[0];
    s.queue.push({ op: 'game.end' }); run(s);

    assert.equal(s.prompt.kind, 'finalScan', 'the mutation infection check scans publicly first');
    const kinds = driveFinale(s);
    assert.ok(p.mutationCard, 'the infected scan card granted a mutation card');
    assert.ok(kinds.includes('choice'), 'the two-card mutation choice still happens after the scan');
    assert.ok(kinds.indexOf('finalScanResult') < kinds.indexOf('choice'), 'scan result precedes the mutation choice');
    assert.ok(kinds.indexOf('choice') < kinds.indexOf('finalDraw'), 'the marker draw runs only after the choice');
});

test('the reveal prompt knows whether another finale player follows', () => {
    const solo = createGame({ rules: 'original', enemySet: 'redux', seed: 'last-in-finale', ui: { finalDraw: true },
        players: [{ name: 'Анна', charId: 'soldier' }] });
    solo.queue = []; solo.prompt = null; solo.resume = null; solo.result = null; solo.shipDestroyed = true;
    const p = solo.players[0];
    const normals = [...p.hand, ...p.deck].filter(c => !c.startsWith('contam#')).slice(0, 1);
    p.hand = []; p.discard = []; p.deck = [...normals, 'contam#last-a'];
    p.larva = true;
    p.objectives = [p.objectives[0]]; p.objective = p.objectives[0];
    solo.queue.push({ op: 'game.end' }); run(solo);
    assert.equal(solo.prompt.kind, 'finalNotice', 'a larva carrier skips the scan');
    driveFinale(solo);
    assert.ok(solo.result);
    // The reveal was passed inside driveFinale; replay the state check cheaply on a fresh solo run:
    const s2 = createGame({ rules: 'original', enemySet: 'redux', seed: 'last-in-finale-2', ui: { finalDraw: true },
        players: [{ name: 'Анна', charId: 'soldier' }] });
    s2.queue = []; s2.prompt = null; s2.resume = null; s2.result = null; s2.shipDestroyed = true;
    const q = s2.players[0];
    q.hand = []; q.discard = []; q.deck = [...normals, 'contam#last-b'];
    q.larva = true; q.objectives = [q.objectives[0]]; q.objective = q.objectives[0];
    s2.queue.push({ op: 'game.end' }); run(s2);
    assert.equal(answer(s2, 0, s2.prompt.id, 'continue'), true);
    while (s2.prompt?.kind === 'finalDraw') assert.equal(answer(s2, 0, s2.prompt.id, 'draw'), true);
    assert.equal(s2.prompt.kind, 'finalReveal');
    assert.equal(s2.prompt.lastInFinale, true, 'the only player: the resolve button leads to the game results');
});

test('scan results for the whole pile ride along with the scan prompt', () => {
    const s = createGame({ rules: 'original', enemySet: 'redux', seed: 'scan-ahead', ui: { finalDraw: true },
        players: [{ name: 'Анна', charId: 'soldier' }] });
    s.queue = []; s.prompt = null; s.resume = null; s.result = null; s.shipDestroyed = true;
    const p = s.players[0];
    const normals = [...p.hand, ...p.deck].filter(c => !c.startsWith('contam#')).slice(0, 1);
    p.hand = []; p.discard = []; p.deck = ['contam#ahead-a', 'contam#ahead-b', ...normals];
    s.secret.contamInfected['contam#ahead-a'] = true;
    p.objectives = [p.objectives[0]]; p.objective = p.objectives[0];
    s.queue.push({ op: 'game.end' }); run(s);
    assert.equal(s.prompt.kind, 'finalScan');
    const v0 = viewFor(s, 0).prompt;
    assert.equal(v0.revealed.length, 0, 'nothing is turned yet');
    // Both verdicts ride along, in the pile's own (shuffled) order — the order itself is not a rule.
    assert.deepEqual([...v0.scanAll].sort((a, b) => (a.id < b.id ? -1 : 1)).map(c => [c.id, c.infected]),
        [['contam#ahead-a', true], ['contam#ahead-b', false]], 'both verdicts were sent ahead with the prompt');
    assert.equal(answer(s, 0, s.prompt.id, 'flip'), true);
    const v1 = viewFor(s, 0).prompt;
    assert.deepEqual(v1.revealed.map(c => c.infected), [v0.scanAll[0].infected], 'after one flip only the first card of the pile is revealed');
    assert.equal(v1.scanAll.length, 2, 'the full pile still rides along');
});

test('scan cards may be checked in any order by naming the card', () => {
    const s = createGame({ rules: 'original', enemySet: 'redux', seed: 'scan-any-order', ui: { finalDraw: true },
        players: [{ name: 'Анна', charId: 'soldier' }] });
    s.queue = []; s.prompt = null; s.resume = null; s.result = null; s.shipDestroyed = true;
    const p = s.players[0];
    p.hand = []; p.discard = []; p.deck = ['contam#order-a', 'contam#order-b', 'contam#order-c'];
    s.secret.contamInfected['contam#order-b'] = true;
    p.objectives = [p.objectives[0]]; p.objective = p.objectives[0];
    s.queue.push({ op: 'game.end' }); run(s);
    assert.equal(s.prompt.kind, 'finalScan');
    const v0 = viewFor(s, 0).prompt;
    const ids0 = v0.scanAll.map(c => c.id);
    const target = v0.scanAll.find(c => c.infected);
    assert.equal(target.id, 'contam#order-b', 'the infected card is somewhere in the pile');
    assert.equal(answer(s, 0, s.prompt.id, { flip: 'flip', card: target.id }), true, 'a named-card flip is accepted');
    const v1 = viewFor(s, 0).prompt;
    assert.deepEqual(v1.revealed.map(c => c.id), ['contam#order-b'], 'the named card turned first');
    assert.deepEqual(v1.scanAll.map(c => c.id), ids0, 'scanAll keeps the original pile order — a turned card stays in its cell, never jumps to the front');
    const turnedAt = v1.scanAll.findIndex(c => c.turned);
    assert.equal(turnedAt, ids0.indexOf('contam#order-b'), 'the turned flag sits at the card\'s original position');
    assert.equal(v1.scanAll[turnedAt].id, 'contam#order-b', 'the turned flag marks the flipped position');
    assert.equal(v1.scanAll[turnedAt].infected, true);
    assert.equal(answer(s, 0, s.prompt.id, { flip: 'flip', card: 'contam#nope' }), false, 'an unknown card id is refused');
    assert.equal(answer(s, 0, s.prompt.id, 'flip'), true, 'a plain flip still turns the next pile card');
});

test('a clean scan ends the check: no larva placed, no eclosion notice afterwards', () => {
    const s = createGame({ rules: 'original', enemySet: 'redux', seed: 'clean-scan-end', ui: { finalDraw: true },
        players: [{ name: 'Анна', charId: 'soldier' }] });
    s.queue = []; s.prompt = null; s.resume = null; s.result = null; s.shipDestroyed = true;
    const p = s.players[0];
    const normal = [...p.hand, ...p.deck].find(c => !c.startsWith('contam#'));
    p.hand = []; p.discard = []; p.deck = [normal, 'contam#clean-x'];
    p.larva = false;
    p.objectives = [p.objectives[0]]; p.objective = p.objectives[0];
    s.queue.push({ op: 'game.end' }); run(s);
    assert.equal(s.prompt.kind, 'finalScan', 'her one contamination card is scanned publicly');
    assert.equal(answer(s, 0, s.prompt.id, 'flip'), true);
    assert.equal(s.prompt.kind, 'finalScanResult');
    assert.equal(s.prompt.found, 0, 'the card is clean');
    assert.equal(s.prompt.lastInFinale, true, 'nobody follows her in the finale');
    assert.equal(answer(s, 0, s.prompt.id, 'continue'), true);
    assert.ok(s.result, 'the finale ends right there — no eclosion notice for a clean player');
    assert.equal(p.status, 'active');
    assert.equal(p.larva, false);
});
